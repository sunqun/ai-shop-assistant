import { withRequestContext } from "@/lib/http/request";
import { NextResponse } from "next/server";
import { readSession } from "@/lib/auth/auth-server";
import { oauthUseCases } from "@/lib/composition";
import { authorizeConfirmSchema } from "@/lib/http/schemas/oauth";
import { AppError } from "@/lib/errors";
import { isSameOrigin } from "@/lib/http/origin";
import { oauthFailure } from "@/lib/http/errors";

export const runtime = "nodejs";

export const POST = withRequestContext(async function (request: Request) {
  const session = await readSession();
  if (!session) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  if (!isSameOrigin(request)) return NextResponse.json({ error: "请求来源无效" }, { status: 403 });
  const formData = await request.formData().catch(() => null);
  if (!formData) return NextResponse.json({ error: "授权参数无效" }, { status: 400 });
  const value = (key: string) => {
    const v = formData.get(key);
    return typeof v === "string" ? v : "";
  };
  const selectedScopes = formData
    .getAll("scope")
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean);
  const body = {
    client_id: value("client_id"),
    redirect_uri: value("redirect_uri"),
    scope: selectedScopes.join(" "),
    state: value("state"),
    code_challenge: value("code_challenge"),
  };
  const parsed = authorizeConfirmSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "授权参数无效" }, { status: 400 });

  const redirectUri = parsed.data.redirect_uri;
  const state = parsed.data.state;

  // 重定向前先确认客户端存在且 redirect_uri 与登记值精确匹配，失败在本地返回错误。
  try {
    await oauthUseCases.verifyAuthorizeTarget(parsed.data.client_id, redirectUri);
  } catch (error) {
    return oauthFailure(error);
  }

  const fail = (error: string) => {
    const url = new URL(redirectUri);
    url.searchParams.set("error", error);
    url.searchParams.set("state", state);
    return NextResponse.redirect(url.toString(), 303);
  };

  try {
    const scopes = parsed.data.scope.split(" ").map((s) => s.trim()).filter(Boolean);
    const { code } = await oauthUseCases.authorize({
      clientId: parsed.data.client_id,
      redirectUri,
      codeChallenge: parsed.data.code_challenge,
      scopes,
      userid: session.userid,
    });
    const url = new URL(redirectUri);
    url.searchParams.set("code", code);
    url.searchParams.set("state", state);
    return NextResponse.redirect(url.toString(), 303);
  } catch (error) {
    console.error("oauth authorize failed", error);
    return fail(error instanceof AppError ? error.code : "server_error");
  }
});
