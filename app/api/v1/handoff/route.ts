import { withRequestContext } from "@/lib/http/request";
import { handoffOrderSchema } from "@/lib/http/schemas/commerce";
import { AppError } from "@/lib/errors";
import { handoffFailure as failure } from "@/lib/http/errors";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { paymentLinkUseCases } from "@/lib/composition";

export const runtime = "nodejs";



export const GET = withRequestContext(async function(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token")?.trim() ?? "";
  try {
    const result = await paymentLinkUseCases.get(token);
    return NextResponse.json({ link: result.view });
  } catch (error) {
    return failure(error);
  }
});

export const POST = withRequestContext(async function(request: Request) {
  let body: { token?: unknown; paymentPassword?: unknown; idempotencyKey?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { code: "INVALID_JSON", message: "请求格式无效。", requestId: randomUUID() },
      { status: 400 }
    );
  }
  try {
    const parsed = handoffOrderSchema.safeParse(body);
    if(!parsed.success) return failure(new AppError("INVALID_PAYMENT_LINK_ORDER"));
    return NextResponse.json(
      await paymentLinkUseCases.submitOrder({
        token: parsed.data.token,
        paymentPassword: parsed.data.paymentPassword,
        idempotencyKey: parsed.data.idempotencyKey,
      })
    );
  } catch (error) {
    return failure(error);
  }
});
