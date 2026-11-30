import { withRequestContext } from "@/lib/http/request";
import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/auth-server";
import { revokeUserSchema } from "@/lib/http/schemas/oauth";
import { oauthUseCases } from "@/lib/composition";
import { oauthError, oauthFailure } from "@/lib/http/errors";
import { isSameOrigin } from "@/lib/http/origin";

export const runtime = "nodejs";

export const POST = withRequestContext(async function (request: Request) {
  const session = await readSession();
  if (!session) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  if (!isSameOrigin(request)) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
  const body: unknown = await request.json().catch(() => null);
  const parsed = revokeUserSchema.safeParse(body ?? {});
  if (!parsed.success) return oauthError(400, "invalid_request", "请求参数无效。");
  try {
    await oauthUseCases.disableClient(session.userid, parsed.data.client_id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return oauthFailure(error);
  }
});
