import { withRequestContext } from "@/lib/http/request";
import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/auth-server";
import { orderSubmissionUseCases } from "@/lib/composition/orders";
import { orderRequestSchema } from "@/lib/http/schemas/commerce";
import { errorResponse, orderSubmissionFailure } from "@/lib/http/errors";
export const runtime = "nodejs";
export const POST = withRequestContext(async function(request: Request) {
  const session = await readSession();
  if (!session) return errorResponse(401, "UNAUTHENTICATED", "请先登录后再创建订单。");
  const body: unknown = await request.json().catch(() => undefined);
  if (body === undefined) return errorResponse(400, "INVALID_JSON", "请求格式无效。");
  const parsed = orderRequestSchema.safeParse(body);
  if (!parsed.success) return errorResponse(400, "INVALID_ORDER_REQUEST", "订单请求无效，请重新确认购物车。");
  try { return NextResponse.json(await orderSubmissionUseCases.submitWebOrder({ ...parsed.data, userid: session.userid })); }
  catch (error) { return orderSubmissionFailure(error); }
});
