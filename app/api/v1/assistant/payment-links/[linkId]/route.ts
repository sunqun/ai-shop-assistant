import { withRequestContext } from "@/lib/http/request";
import { paymentLinkDeletionFailure } from "@/lib/http/errors";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/auth-server";
import { paymentLinkUseCases } from "@/lib/composition";

export const runtime = "nodejs";

export const DELETE = withRequestContext(async function(
  _request: Request,
  { params }: { params: Promise<{ linkId: string }> }
) {
  const session = await readSession();
  if (!session)
    return NextResponse.json(
      { code: "UNAUTHENTICATED", message: "请先登录后删除支付短链。", requestId: randomUUID() },
      { status: 401 }
    );
  try {
    const { linkId } = await params;
    await paymentLinkUseCases.delete(session.userid, linkId);
    return new Response(null, { status: 204 });
  } catch (error) { return paymentLinkDeletionFailure(error); }
});
