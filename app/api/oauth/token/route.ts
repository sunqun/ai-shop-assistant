import { withRequestContext } from "@/lib/http/request";
import { NextResponse } from "next/server";
import { parseBasicAuth } from "@/lib/auth/oauth-server";
import { tokenRequestSchema } from "@/lib/http/schemas/oauth";
import { oauthUseCases } from "@/lib/composition";
import { oauthError, oauthFailure } from "@/lib/http/errors";

export const runtime = "nodejs";

// OAuth token 端点按 RFC 6749 使用 application/x-www-form-urlencoded，同时兼容 JSON。
async function parseTokenBody(request: Request): Promise<Record<string, string> | null> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const text = await request.text().catch(() => null);
    if (text === null) return null;
    const body: Record<string, string> = {};
    for (const [key, value] of new URLSearchParams(text)) body[key] = value;
    return body;
  }
  const json: unknown = await request.json().catch(() => null);
  return json && typeof json === "object" && !Array.isArray(json)
    ? (json as Record<string, string>)
    : null;
}

export const POST = withRequestContext(async function (request: Request) {
  const basic = parseBasicAuth(request.headers.get("authorization"));
  if (!basic) return oauthError(401, "invalid_client", "缺少客户端认证。");
  const body = await parseTokenBody(request);
  const parsed = tokenRequestSchema.safeParse(body ?? {});
  if (!parsed.success) return oauthError(400, "invalid_request", "请求参数无效。");
  try {
    const result = await oauthUseCases.exchangeToken({
      grant_type: parsed.data.grant_type,
      client_id: basic.clientId,
      client_secret: basic.clientSecret,
      code: parsed.data.code,
      code_verifier: parsed.data.code_verifier,
      redirect_uri: parsed.data.redirect_uri,
      refresh_token: parsed.data.refresh_token,
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return oauthFailure(error);
  }
});
