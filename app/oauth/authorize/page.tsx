import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth/auth-server";
import { transactions } from "@/lib/infrastructure/transaction";
import { oauthRepository } from "@/lib/infrastructure/repositories/oauth-repository";
import { authorizeQuerySchema } from "@/lib/http/schemas/oauth";
import { SCOPE_LABELS, isOAuthScope, type OAuthScope } from "@/lib/domain/oauth/scopes";
import { oauthUseCases } from "@/lib/composition";
import { AppError } from "@/lib/errors";
import { ScopeConsentForm } from "./scope-consent-form";

export default async function AuthorizePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const query: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") query[key] = value;
  }
  const parsed = authorizeQuerySchema.safeParse(query);
  if (!parsed.success) return <div>授权参数无效。</div>;

  const session = await readSession();
  if (!session) {
    const returnTo = `/oauth/authorize?${new URLSearchParams(query).toString()}`;
    redirect(`/?login=1&returnTo=${encodeURIComponent(returnTo)}`);
  }

  const client = await transactions.read((tx) =>
    oauthRepository.findClient(tx, parsed.data.client_id),
  );
  if (!client || client.revokedAt) return <div>客户端不存在或已禁用。</div>;
  if (client.redirectUri !== parsed.data.redirect_uri) return <div>redirect_uri 与登记值不一致。</div>;

  const current = await transactions.read((tx) =>
    oauthRepository.findCurrentAuthorization(tx, parsed.data.client_id, session.userid),
  );
  const grantedScopes = new Set(current?.scopes ?? []);

  const requested = parsed.data.scope
    .split(" ")
    .map((s) => s.trim())
    .filter(Boolean);
  const validScopes = requested.filter((s): s is OAuthScope => isOAuthScope(s));
  // 完整校验请求 scope：含未知 scope 或全部无效时拒绝，避免静默丢弃后误入自动授权。
  if (validScopes.length === 0 || validScopes.length !== requested.length) {
    return <div>授权参数无效。</div>;
  }

  // 已完全授权时无需再次征得用户同意，直接签发授权码并跳回客户端。
  if (validScopes.every((s) => grantedScopes.has(s))) {
    const url = new URL(parsed.data.redirect_uri);
    url.searchParams.set("state", parsed.data.state);
    try {
      const { code } = await oauthUseCases.authorize({
        clientId: parsed.data.client_id,
        redirectUri: parsed.data.redirect_uri,
        codeChallenge: parsed.data.code_challenge,
        scopes: validScopes,
        userid: session.userid,
        requireExistingGrant: true,
      });
      url.searchParams.set("code", code);
    } catch (error) {
      console.error("oauth authorize failed", error);
      url.searchParams.set("error", error instanceof AppError ? error.code : "server_error");
    }
    redirect(url.toString());
  }

  const scopeOptions = validScopes.map((scope) => ({
    value: scope,
    label: SCOPE_LABELS[scope],
    granted: grantedScopes.has(scope),
  }));

  const denyUrl = new URL(parsed.data.redirect_uri);
  denyUrl.searchParams.set("error", "access_denied");
  denyUrl.searchParams.set("state", parsed.data.state);

  return (
    <ScopeConsentForm
      clientName={client.name}
      scopes={scopeOptions}
      clientId={parsed.data.client_id}
      redirectUri={parsed.data.redirect_uri}
      state={parsed.data.state}
      codeChallenge={parsed.data.code_challenge}
      denyUrl={denyUrl.toString()}
      showGrantStatus={current !== null}
    />
  );
}
