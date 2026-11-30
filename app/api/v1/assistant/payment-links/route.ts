import { withRequestContext } from "@/lib/http/request";
import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/auth-server";
import { resolveAssistantContext } from "@/lib/auth/oauth-server";
import { paymentLinkUseCases } from "@/lib/composition/payment-links";
import { paymentLinkRequestSchema } from "@/lib/http/schemas/commerce";
import { errorResponse, paymentLinkFailure, paymentLinkCreationFailure } from "@/lib/http/errors";
export const runtime = "nodejs";
export const GET = withRequestContext(async function() {
  const session=await readSession();
  if(!session) return errorResponse(401,"UNAUTHENTICATED","请先登录后查看支付短链。");
  try { return NextResponse.json({links:await paymentLinkUseCases.list(session.userid)}); }
  catch(error) { return paymentLinkFailure(error); }
});
export const POST = withRequestContext(async function(request:Request) {
  const ctx=await resolveAssistantContext(request, "payment_link:create");
  if(!ctx) return errorResponse(401,"UNAUTHENTICATED","请先登录后生成支付短链。");
  if("forbidden" in ctx) return errorResponse(403,"FORBIDDEN","缺少所需权限。");
  const body:unknown=await request.json().catch(()=>undefined);
  if(body===undefined) return errorResponse(400,"INVALID_JSON","请求格式无效。");
  const parsed=paymentLinkRequestSchema.safeParse(body);
  if(!parsed.success) return errorResponse(400,"INVALID_PAYMENT_LINK_REQUEST","支付短链参数无效。");
  try { return NextResponse.json({link:await paymentLinkUseCases.create({...parsed.data,userid:ctx.userid})},{status:201}); }
  catch(error) { return paymentLinkCreationFailure(error); }
});
