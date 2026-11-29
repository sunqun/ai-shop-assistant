import { withRequestContext } from "@/lib/http/request";
import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/auth-server";
import { quoteUseCases } from "@/lib/composition/quotes";
import { quoteRequestSchema } from "@/lib/http/schemas/commerce";
import { errorResponse, quoteFailure } from "@/lib/http/errors";
export const runtime = "nodejs";
export const POST = withRequestContext(async function(request: Request) {
  const session = await readSession();
  if (!session) return errorResponse(401, "UNAUTHENTICATED", "请先登录后再查看购物车报价。");
  const body: unknown = await request.json().catch(() => undefined);
  if (body === undefined) return errorResponse(400, "INVALID_JSON", "请求格式无效。");
  const parsed = quoteRequestSchema.safeParse(body);
  if (!parsed.success) return errorResponse(400, "INVALID_QUOTE_REQUEST", "报价请求无效。");
  try { return NextResponse.json(await quoteUseCases.quote({ ...parsed.data, userid: session.userid, expectedSource: "WEB" })); }
  catch (error) { return quoteFailure(error); }
});
