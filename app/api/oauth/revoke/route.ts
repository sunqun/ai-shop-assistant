import { withRequestContext } from "@/lib/http/request";
import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/auth-server";
import { parseBasicAuth } from "@/lib/auth/oauth-server";
import { revokeUserSchema, revokeInstanceSchema } from "@/lib/http/schemas/oauth";
import { oauthUseCases } from "@/lib/composition";
import { oauthError, oauthFailure } from "@/lib/http/errors";
import { isSameOrigin } from "@/lib/http/origin";

export const runtime = "nodejs";

export const POST = withRequestContext(async function (request: Request) {
  const body: unknown = request.headers.get("content-type")?.includes("application/x-www-form-urlencoded")
    ? await request.text().then((text) => Object.fromEntries(new URLSearchParams(text))).catch(() => null)
    : await request.json().catch(() => null);
  const basic = parseBasicAuth(request.headers.get("authorization"));
  try {
    if (basic) {
      const parsed = revokeInstanceSchema.safeParse(body ?? {});
      if (!parsed.success) return oauthError(400, "invalid_request", "请求参数无效。");
      await oauthUseCases.revokeInstanceAuthorization({
        clientId: basic.clientId,
        clientSecret: basic.clientSecret,
        token: parsed.data.token,
      });
      return NextResponse.json({ ok: true });
    }
    const session = await readSession();
    if (!session) return oauthError(401, "invalid_client", "请先登录。");
    if (!isSameOrigin(request)) return oauthError(403, "invalid_request", "请求来源无效。");
    const parsed = revokeUserSchema.safeParse(body ?? {});
    if (!parsed.success) return oauthError(400, "invalid_request", "请求参数无效。");
    await oauthUseCases.revokeUserAuthorization(session.userid, parsed.data.client_id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return oauthFailure(error);
  }
});
