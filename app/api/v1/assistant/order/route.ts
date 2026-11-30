import { withRequestContext } from "@/lib/http/request";
import { NextResponse } from "next/server";
import { resolveAssistantContext } from "@/lib/auth/oauth-server";
import { commerceUseCases } from "@/lib/composition";
import { aiOrderRequestSchema } from "@/lib/http/schemas/commerce";
import { errorResponse, aiCommerceFailure } from "@/lib/http/errors";
export const runtime = "nodejs";
export const POST = withRequestContext(async function(request: Request) {
  const ctx = await resolveAssistantContext(request, "order:create");
  if (!ctx) return errorResponse(401,"UNAUTHENTICATED","请先登录后再提交订单。");
  if ("forbidden" in ctx) return errorResponse(403,"FORBIDDEN","缺少所需权限。");
  const body: unknown = await request.json().catch(() => undefined);
  if(body === undefined) return errorResponse(400,"INVALID_JSON","请求格式无效。");
  const parsed = aiOrderRequestSchema.safeParse(body);
  if(!parsed.success) return errorResponse(400,"INVALID_ORDER_REQUEST","AI 请求参数无效。");
  try { return NextResponse.json(await commerceUseCases.submitOrder({ ...parsed.data, userid:ctx.userid, mcpAuthorized:ctx.mcpAuthorized })); }
  catch(error) { return aiCommerceFailure(error,"order"); }
});
