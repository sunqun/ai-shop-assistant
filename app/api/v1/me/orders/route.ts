import { withRequestContext } from "@/lib/http/request";
import { orderListFailure } from "@/lib/http/errors";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/auth-server";
import { orderQueryUseCases } from "@/lib/composition/orders";

export const runtime = "nodejs";

export const GET = withRequestContext(async function() {
  const session = await readSession();
  if (!session)
    return NextResponse.json(
      { code: "UNAUTHENTICATED", message: "请先登录后查看订单。", requestId: randomUUID() },
      { status: 401 }
    );
  try {
    return NextResponse.json(
      { orders: await orderQueryUseCases.listUserOrders(session.userid) },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (error) { return orderListFailure(error); }
});
