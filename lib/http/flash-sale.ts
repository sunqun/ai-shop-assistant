import "server-only";
import type { FlashSaleReservation } from "@/lib/domain/flash-sale/types";
import type { FlashSaleReservation as ReservationDto } from "@/contracts/flash-sale";
import { FLASH_SALE_PRICE_MINOR } from "@/lib/domain/flash-sale/rules";
import { readSession } from "@/lib/auth/auth-server";
import { errorResponse, flashSaleFailure } from "./errors";
import { isSameOrigin } from "./origin";

export function toFlashSaleDto(row: FlashSaleReservation): ReservationDto {
  const messages: Record<FlashSaleReservation["status"], string> = {
    scheduled: "已预约，到点自动尝试购买；关闭网页也会继续执行。",
    processing: "正在抢购；若暂未收到结果，请查询原预约，不要重复购买。",
    ordered: "抢购成功，订单已创建。",
    canceled: "已取消抢购。",
    sold_out: "福袋已售罄，本次未购买成功。",
    price_changed: "金额或优惠发生变化，已放弃购买。",
    failed: row.errorCode === "AUTHORIZATION_REQUIRED" ? "AI 下单授权已失效，未购买。" :
      row.errorCode === "FLASH_SALE_LIMIT_REACHED" ? "当前账号已经购买过福袋。" : "本次抢购未完成。",
  };
  return {
    reservationId: row.reservationId, revision: row.revision,
    product: { id: row.productId, name: row.productName, price: FLASH_SALE_PRICE_MINOR / 100, currency: "TWD" },
    quantity: 1, executeAt: row.executeAt, serverTime: new Date().toISOString(),
    status: row.status, price: {
      subtotalMinor: row.price.subtotalMinor, discountMinor: row.price.discountMinor,
      shippingMinor: row.price.shippingMinor, totalDueMinor: row.price.totalDueMinor,
    },
    orderGroupId: row.orderGroupId, message: messages[row.status], canCancel: row.status === "scheduled",
  };
}

export async function flashSaleResponse(request: Request, action: (userid: string) => Promise<Response>) {
  if (request.method !== "GET" && !isSameOrigin(request))
    return errorResponse(403, "FORBIDDEN", "请求来源无效。");
  try {
    const session = await readSession();
    if (!session) return errorResponse(401, "UNAUTHENTICATED", "请先登录后使用抢购预约。");
    return await action(session.userid);
  } catch (error) {
    return flashSaleFailure(error);
  }
}
