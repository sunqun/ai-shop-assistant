import { withRequestContext } from "@/lib/http/request";
import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/auth-server";
import { cartUseCases } from "@/lib/composition/cart";
import { cartRequestSchema } from "@/lib/http/schemas/commerce";
import { errorResponse, cartMutationFailure } from "@/lib/http/errors";
export const runtime = "nodejs";
export const POST = withRequestContext(async function(request: Request) {
  const session = await readSession();
  if (!session) return errorResponse(401, "UNAUTHENTICATED", "请先登录后再加入购物车。");
  const body: unknown = await request.json().catch(() => undefined);
  if (body === undefined) return errorResponse(400, "INVALID_JSON", "请求格式无效。");
  const parsed = cartRequestSchema.safeParse(body);
  if (!parsed.success) return errorResponse(400, "INVALID_CART_REQUEST", "购物车请求无效。");
  try { return NextResponse.json(await cartUseCases.reconcile({ ...parsed.data, userid: session.userid, source: "WEB" })); }
  catch (error) { return cartMutationFailure(error); }
});
