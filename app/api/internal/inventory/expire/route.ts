import { withRequestContext } from "@/lib/http/request";
import { inventoryExpiryFailure } from "@/lib/http/errors";
/**
 * 库存预占过期清理定时任务（内部接口）。
 *
 * 购物车下单后会为 SKU 预留库存（inventory_reservations），并设置过期时间。
 * 本接口由 cron 定时触发，负责把已过期但仍处于 ACTIVE 状态的预占记录释放掉：
 *   1. 校验内部任务密钥（INVENTORY_CRON_SECRET），仅允许授权调用；
 *   2. 分批（每批 500 条）用行锁查询已过期预占记录；
 *   3. 在事务内依次：扣减 SKU 的已预占数量、把预占记录标记为 EXPIRED、写入 EXPIRED 事件；
 *   4. 循环处理直到某批数量不足 500（表示已清空），返回本次释放的总条数。
 */
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { expireInventoryReservations } from "@/lib/composition/inventory";

export const runtime = "nodejs";


// 校验调用方是否持有正确的 Bearer token（使用 timingSafeEqual 避免时序侧信道攻击）
function authorized(request: Request) {
  const secret = process.env.INVENTORY_CRON_SECRET;
  const authorization = request.headers.get("authorization") ?? "";
  if (!secret || !authorization.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(authorization.slice(7));
  const expected = Buffer.from(secret);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export const POST = withRequestContext(async function(request: Request) {
  if (!process.env.INVENTORY_CRON_SECRET) {
    return NextResponse.json({ code: "EXPIRY_JOB_UNCONFIGURED" }, { status: 503 });
  }
  if (!authorized(request)) {
    return NextResponse.json({ code: "UNAUTHORIZED" }, { status: 401 });
  }

  try {
    return NextResponse.json(await expireInventoryReservations());
  } catch (error) { return inventoryExpiryFailure(error); }
});
