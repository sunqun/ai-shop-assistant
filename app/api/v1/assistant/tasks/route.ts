import { NextResponse } from "next/server";
import { z } from "zod";
import { shoppingTaskResponse, shoppingTaskResultResponse } from "@/lib/shop-task/shopping-task-http";
import { shoppingTaskUseCases } from "@/lib/composition";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const schema = z
  .object({
    query: z.string().trim().min(1).max(1000),
    idempotencyKey: z.string().uuid(),
  })
  .strict();

export async function POST(request: Request) {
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
}

export async function GET() {
  return shoppingTaskResponse(async (userid) => {
    const task = await shoppingTaskUseCases.getActive(userid);
    return NextResponse.json({ task: task ? shoppingTaskUseCases.toView(task) : null });
  });
}
