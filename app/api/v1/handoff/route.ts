import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { paymentLinkUseCases } from "@/lib/composition";

export const runtime = "nodejs";

function failure(error: unknown) {
  const code = error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : "PAYMENT_LINK_UNAVAILABLE";
  const requestId = randomUUID();
  const statuses: Record<string, number> = {
    PAYMENT_LINK_NOT_FOUND: 404,
    OUT_OF_STOCK: 409,
    INVALID_PAYMENT_LINK_ORDER: 400,
    PAYMENT_LINK_UNAVAILABLE: 503,
  };
  const messages: Record<string, string> = {
    PAYMENT_LINK_NOT_FOUND: "支付短链不存在或已删除。",
    OUT_OF_STOCK: "当前商品暂时无库存，请稍后重试。",
    INVALID_PAYMENT_LINK_ORDER: "请输入支付密码后再下单。",
  };
  if (code === "PAYMENT_LINK_UNAVAILABLE")
    console.error("payment handoff request failed", { requestId, error });
  return NextResponse.json(
    { code, message: messages[code] ?? "支付短链服务暂时无法使用，请稍后重试。", requestId },
    { status: statuses[code] ?? 400 }
  );
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token")?.trim() ?? "";
  try {
    const result = await paymentLinkUseCases.get(token);
    return NextResponse.json({ link: result.view });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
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
    if (
      !body ||
      typeof body.token !== "string" ||
      typeof body.paymentPassword !== "string" ||
      typeof body.idempotencyKey !== "string"
    ) {
      const error = new Error("INVALID_PAYMENT_LINK_ORDER");
      Object.assign(error, { code: "INVALID_PAYMENT_LINK_ORDER" });
      throw error;
    }
    return NextResponse.json(
      await paymentLinkUseCases.submitOrder({
        token: body.token,
        paymentPassword: body.paymentPassword,
        idempotencyKey: body.idempotencyKey,
      })
    );
  } catch (error) {
    return failure(error);
  }
}
