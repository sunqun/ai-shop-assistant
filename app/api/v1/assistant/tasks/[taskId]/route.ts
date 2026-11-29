import { NextResponse } from "next/server";
import { z } from "zod";
import { shoppingTaskResponse } from "@/lib/shop-task/shopping-task-http";
import { shoppingTaskUseCases } from "@/lib/composition";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ taskId: string }> }) {
  return shoppingTaskResponse(async (userid) => {
    const { taskId } = await context.params;
    if (!z.string().uuid().safeParse(taskId).success)
      return NextResponse.json(
        { code: "INVALID_TASK_ID", message: "购物任务标识无效。" },
        { status: 400 }
      );
    return NextResponse.json({ task: shoppingTaskUseCases.toView(await shoppingTaskUseCases.get(userid, taskId)) });
  });
}
