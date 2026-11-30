import { withRequestContext } from "@/lib/http/request";
import { toTaskDto } from "@/lib/http/views";
import { schema } from "./schema";
import { NextResponse } from "next/server";
import { shoppingTaskResponse, shoppingTaskResultResponse } from "@/lib/http/shopping-task-http";
import { shoppingTaskUseCases } from "@/lib/composition";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";


export const POST = withRequestContext(async function(request: Request) {
  return shoppingTaskResponse(async (userid) => {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success)
      return NextResponse.json(
        { code: "INVALID_TASK_REQUEST", message: "请提供有效的购物需求和交互模式。" },
        { status: 400 }
      );
    return shoppingTaskResultResponse(
      { task: await shoppingTaskUseCases.create({ ...parsed.data, userid }) },
      202
    );
  });
});

export const GET = withRequestContext(async function() {
  return shoppingTaskResponse(async (userid) => {
    const task = await shoppingTaskUseCases.getActive(userid);
    return NextResponse.json({ task: task ? toTaskDto(shoppingTaskUseCases.toView(task)) : null });
  });
});
