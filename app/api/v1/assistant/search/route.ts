import { withRequestContext } from "@/lib/http/request";
import { searchFailureStatus } from "@/lib/http/errors";
import { searchRequestSchema } from "@/lib/http/schemas/catalog";
import { assistantSearchFailure } from "@/lib/http/errors";
import { NextResponse } from "next/server";
import { assistantSearchUseCase } from "@/lib/composition";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SearchBody = { query?: unknown; cursor?: unknown; pageSize?: unknown; sessionId?: unknown };

export const POST = withRequestContext(async function(request: Request) {
  let body: SearchBody;
  try {
    body = (await request.json()) as SearchBody;
  } catch {
    return NextResponse.json(
      { code: "INVALID_REQUEST", message: "请求格式无效。" },
      { status: 400 }
    );
  }
  const parsed = searchRequestSchema.safeParse(body);
  if(!parsed.success) return NextResponse.json({code:"INVALID_QUERY",message:"请描述你想找的商品。"},{status:400});
  const {query,pageSize,cursor,sessionId}=parsed.data;
  try {
    const result = await assistantSearchUseCase.search({
      query,
      pageSize,
      cursor,
      sessionId,
    });
    if (!result.ok) {
      return NextResponse.json(
        { code: result.code, message: result.message },
        { status: searchFailureStatus(result.retryable) }
      );
    }
    return NextResponse.json({
      products: result.data.products,
      nextCursor: result.data.nextCursor,
      intentSummary: result.intentSummary,
      routing: result.routing,
      reply: result.reply,
      sessionId: result.sessionId,
      clarification: result.data.clarification,
      clarificationContext: result.data.clarificationContext,
    });
  } catch (error) { return assistantSearchFailure(error); }
});
