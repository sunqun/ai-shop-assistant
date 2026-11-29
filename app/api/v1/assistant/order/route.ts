import { withRequestContext } from "@/lib/http/request";
import { NextResponse } from "next/server";
import { readSession, isMcpAuthorized } from "@/lib/auth/auth-server";
import { commerceUseCases } from "@/lib/composition";
import { aiOrderRequestSchema } from "@/lib/http/schemas/commerce";
import { errorResponse, aiCommerceFailure } from "@/lib/http/errors";
export const runtime = "nodejs";
export const POST = withRequestContext(async function(request: Request) {
  const session = await readSession();
  if (!session) return errorResponse(401,"UNAUTHENTICATED","请先登录后再提交订单。");
  const body: unknown = await request.json().catch(() => undefined);
  if(body === undefined) return errorResponse(400,"INVALID_JSON","请求格式无效。");
  const parsed = aiOrderRequestSchema.safeParse(body);
  if(!parsed.success) return errorResponse(400,"INVALID_ORDER_REQUEST","AI 请求参数无效。");
  try { return NextResponse.json(await commerceUseCases.submitOrder({ ...parsed.data, userid:session.userid, mcpAuthorized:isMcpAuthorized(request) })); }
  catch(error) { return aiCommerceFailure(error,"order"); }
});
