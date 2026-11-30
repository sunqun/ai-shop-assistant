import { withRequestContext } from "@/lib/http/request";
import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/auth-server";
import { oauthUseCases } from "@/lib/composition";
import { oauthFailure } from "@/lib/http/errors";
import { isSameOrigin } from "@/lib/http/origin";

export const runtime = "nodejs";

export const POST = withRequestContext(async function (request: Request) {
  const session = await readSession();
  if (!session) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  if (!isSameOrigin(request)) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
  try {
    const { code } = await oauthUseCases.issueEnrollmentCode(session.userid);
    return NextResponse.json({ code }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return oauthFailure(error);
  }
});
