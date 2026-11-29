import { withRequestContext } from "@/lib/http/request";
import { NextResponse } from "next/server";
import { readSession, isMcpAuthorized } from "@/lib/auth/auth-server";
import { commerceUseCases } from "@/lib/composition";
import { quoteRequestSchema } from "@/lib/http/schemas/commerce";
import { errorResponse, aiCommerceFailure } from "@/lib/http/errors";
export const runtime = "nodejs";
export const POST = withRequestContext(async function(request: Request) {
  const session = await readSession();
  if (!session) return errorResponse(401,"UNAUTHENTICATED","请先登录后查看 AI 报价。");
  const body: unknown = await request.json().catch(() => undefined);
  if(body === undefined) return errorResponse(400,"INVALID_JSON","请求格式无效。");
  const parsed = quoteRequestSchema.safeParse(body);
  if(!parsed.success) return errorResponse(400,"INVALID_QUOTE_REQUEST","AI 请求参数无效。");
  try { return NextResponse.json(await commerceUseCases.quote({ cartVersion:parsed.data.cartVersion, userid:session.userid, expectedSource:"AI", mcpAuthorized:isMcpAuthorized(request) })); }
  catch(error) { return aiCommerceFailure(error,"quote"); }
});
