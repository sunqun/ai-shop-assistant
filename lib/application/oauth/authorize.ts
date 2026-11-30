import { AppError } from "@/lib/errors";
import { isOAuthScope, scopesCover, normalizeScopes } from "@/lib/domain/oauth/scopes";
import type { OAuthClientRecord } from "@/lib/ports/repositories/oauth-repository";
import type { TransactionContext } from "@/lib/ports/transaction";
import type { OAuthDependencies } from "./types";

const CODE_TTL_MS = 10 * 60 * 1000;

async function assertClientRedirect(
  deps: OAuthDependencies,
  tx: TransactionContext,
  clientId: string,
  redirectUri: string,
  lock = false
): Promise<OAuthClientRecord> {
  const client = await (lock ? deps.oauth.lockClient(tx, clientId) : deps.oauth.findClient(tx, clientId));
  if (!client || client.revokedAt) throw new AppError("invalid_client", "客户端不存在或已禁用。");
  if (client.redirectUri !== redirectUri) {
    throw new AppError("invalid_request", "redirect_uri 与登记值不一致。");
  }
  return client;
}

// 供授权入口在重定向前校验目标安全；校验失败抛错，由调用方在本地返回错误。
export async function verifyAuthorizeTarget(
  deps: OAuthDependencies,
  clientId: string,
  redirectUri: string
): Promise<OAuthClientRecord> {
  return deps.transactions.read((tx) => assertClientRedirect(deps, tx, clientId, redirectUri));
}

export type AuthorizeInput = {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  scopes: string[];
  userid: string;
  requireExistingGrant?: boolean;
};

export type AuthorizeResult = {
  code: string;
};

export async function authorize(deps: OAuthDependencies, input: AuthorizeInput): Promise<AuthorizeResult> {
  if (!input.scopes.length || !input.scopes.every(isOAuthScope)) {
    throw new AppError("invalid_scope", "包含未知 scope。");
  }
  return deps.transactions.run(async (tx) => {
    // Serialize authorization changes on the client, including when no current grant exists.
    const client = await assertClientRedirect(deps, tx, input.clientId, input.redirectUri, true);
    if (!scopesCover(client.allowedScopes, input.scopes)) {
      throw new AppError("invalid_scope", "请求的 scope 超出客户端权限。");
    }

    const normalized = normalizeScopes(input.scopes);
    const current = await deps.oauth.findCurrentAuthorization(tx, input.clientId, input.userid);
    if (input.requireExistingGrant && (!current || !scopesCover(current.scopes, normalized))) {
      throw new AppError("access_denied", "授权已变化，请重新确认权限。");
    }
    let authorizationId: string;
    if (current && scopesCover(current.scopes, normalized)) {
      authorizationId = current.authorizationId;
    } else {
      if (current) await deps.oauth.supersedeAuthorization(tx, current.authorizationId);
      authorizationId = deps.crypto.randomId();
      await deps.oauth.insertAuthorization(tx, {
        authorizationId,
        clientId: input.clientId,
        userid: input.userid,
        scopes: normalized,
      });
    }

    const code = deps.crypto.randomToken();
    await deps.oauth.insertAuthorizationCode(
      tx,
      deps.crypto.tokenHash(code),
      authorizationId,
      input.codeChallenge,
      input.redirectUri,
      new Date(deps.now().getTime() + CODE_TTL_MS),
      normalized
    );
    return { code };
  });
}
