import { withRequestContext } from "@/lib/http/request";
import { toAssistantMessageDto } from "@/lib/http/views";
import { schema } from "./schema";
import { NextResponse } from "next/server";
import { shoppingTaskResponse, shoppingTaskResultResponse } from "@/lib/http/shopping-task-http";
import { assistantMessageUseCase } from "@/lib/composition";
import { isSameOrigin } from "@/lib/http/origin";
import { errorResponse } from "@/lib/http/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export const POST = withRequestContext(async function(request: Request) {
  if (!isSameOrigin(request)) return errorResponse(403, "FORBIDDEN", "请求来源无效。");
  return shoppingTaskResponse(async (userid) => {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success)
      return NextResponse.json(
        { code: "INVALID_MESSAGE", message: "请提供有效的消息和任务上下文。" },
        { status: 400 }
      );
    return shoppingTaskResultResponse(toAssistantMessageDto(await assistantMessageUseCase.handle({ ...parsed.data, userid })));
  });
});
