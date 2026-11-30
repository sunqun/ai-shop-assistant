import { withRequestContext } from "@/lib/http/request";
import { cartReadFailure } from "@/lib/http/errors";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/auth-server";
import { cartUseCases } from "@/lib/composition/cart";

export const runtime = "nodejs";

export const GET = withRequestContext(async function() {
  const session = await readSession();
  if (!session)
    return NextResponse.json(
      { code: "UNAUTHENTICATED", message: "请先登录后再查看购物车。", requestId: randomUUID() },
      { status: 401 }
    );
  try {
    return NextResponse.json(await cartUseCases.getUserCart(session.userid, "WEB"));
  } catch (error) { return cartReadFailure(error); }
});
