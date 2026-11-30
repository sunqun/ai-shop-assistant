import { withRequestContext } from "@/lib/http/request";
import { toTaskDto } from "@/lib/http/views";
import { NextResponse } from "next/server";
import { z } from "zod";
import { shoppingTaskResponse } from "@/lib/http/shopping-task-http";
import { shoppingTaskUseCases } from "@/lib/composition";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withRequestContext(async function(_request: Request, context: { params: Promise<{ taskId: string }> }) {
  return shoppingTaskResponse(async (userid) => {
    const { taskId } = await context.params;
    if (!z.string().uuid().safeParse(taskId).success)
      return NextResponse.json(
        { code: "INVALID_TASK_ID", message: "购物任务标识无效。" },
        { status: 400 }
      );
    return NextResponse.json({ task: toTaskDto(shoppingTaskUseCases.toView(await shoppingTaskUseCases.get(userid, taskId))) });
  });
});
