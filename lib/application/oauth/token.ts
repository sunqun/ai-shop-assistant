import { AppError } from "@/lib/errors";
import type { TransactionContext } from "@/lib/ports/transaction";
import type {
  OAuthClientRecord,
  OAuthAuthorizationRecord,
} from "@/lib/ports/repositories/oauth-repository";
import type { OAuthDependencies } from "./types";
import { authenticateClient } from "./client-auth";
import { scopesCover } from "@/lib/domain/oauth/scopes";

const ACCESS_TTL_SECONDS = 60 * 60;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type TokenResult = {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  scope: string;
  refresh_token: string;
};

export type TokenRequest = {
  grant_type: "authorization_code" | "refresh_token";
  client_id: string;
  client_secret: string;
  code?: string;
  code_verifier?: string;
  redirect_uri?: string;
  refresh_token?: string;
};

function expiresAt(now: Date, ms: number): Date {
  return new Date(now.getTime() + ms);
}

async function issueTokens(
  deps: OAuthDependencies,
  tx: TransactionContext,
  authorization: OAuthAuthorizationRecord,
  client: OAuthClientRecord,
  scopes: string[],
  familyId: string,
  familyExpiresAt: Date
): Promise<TokenResult> {
  const accessToken = deps.crypto.randomToken();
  const refreshToken = deps.crypto.randomToken();
  const now = deps.now();
  await deps.oauth.insertToken(tx, {
    tokenHash: deps.crypto.tokenHash(accessToken),
    tokenType: "ACCESS",
    familyId,
    authorizationId: authorization.authorizationId,
    userid: authorization.userid,
    clientId: client.clientId,
    scopes,
    expiresAt: expiresAt(now, ACCESS_TTL_SECONDS * 1000),
  });
  await deps.oauth.insertToken(tx, {
    tokenHash: deps.crypto.tokenHash(refreshToken),
    tokenType: "REFRESH",
    familyId,
    authorizationId: authorization.authorizationId,
    userid: authorization.userid,
    clientId: client.clientId,
    scopes,
    expiresAt: familyExpiresAt,
  });
  return {
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: ACCESS_TTL_SECONDS,
    scope: scopes.join(" "),
    refresh_token: refreshToken,
  };
}

async function exchangeCode(
  deps: OAuthDependencies,
  tx: TransactionContext,
  input: TokenRequest
): Promise<TokenResult> {
  const client = await authenticateClient(deps, tx, input.client_id, input.client_secret);
  if (!input.code || !input.code_verifier || !input.redirect_uri) {
    throw new AppError("invalid_request", "缺少 code / code_verifier / redirect_uri。");
  }
  const code = await deps.oauth.findAuthorizationCode(tx, deps.crypto.tokenHash(input.code));
  if (!code || code.consumedAt || code.expiresAt.getTime() <= deps.now().getTime()) {
    throw new AppError("invalid_grant", "授权码无效或已过期。");
  }
  if (code.redirectUri !== input.redirect_uri) {
    throw new AppError("invalid_grant", "redirect_uri 不匹配。");
  }
  if (!deps.crypto.verifyCodeChallenge(input.code_verifier, code.codeChallenge)) {
    throw new AppError("invalid_grant", "PKCE 校验失败。");
  }
  const authorization = await deps.oauth.findAuthorization(tx, code.authorizationId);
  if (!authorization || authorization.revokedAt || authorization.supersededAt) {
    throw new AppError("invalid_grant", "授权已失效。");
  }
  if (authorization.clientId !== client.clientId) {
    throw new AppError("invalid_grant", "授权不属于该客户端。");
  }
  if (!scopesCover(authorization.scopes, code.scopes)) {
    throw new AppError("invalid_grant", "授权范围已失效。");
  }
  const consumed = await deps.oauth.consumeAuthorizationCode(tx, deps.crypto.tokenHash(input.code));
  if (!consumed) throw new AppError("invalid_grant", "授权码已被使用。");
  return issueTokens(deps, tx, authorization, client, code.scopes, deps.crypto.randomId(), expiresAt(deps.now(), REFRESH_TTL_MS));
}

async function revokeFamily(deps: OAuthDependencies, familyId: string): Promise<void> {
  await deps.transactions.run((tx) => deps.oauth.revokeTokenFamily(tx, familyId));
}

async function refreshToken(deps: OAuthDependencies, input: TokenRequest): Promise<TokenResult> {
  const client = await deps.transactions.read((tx) =>
    authenticateClient(deps, tx, input.client_id, input.client_secret)
  );
  if (!input.refresh_token) throw new AppError("invalid_request", "缺少 refresh_token。");
  const refreshTokenValue = input.refresh_token;
  const refresh = await deps.transactions.read((tx) =>
    deps.oauth.findToken(tx, deps.crypto.tokenHash(refreshTokenValue))
  );
  if (!refresh || refresh.tokenType !== "REFRESH") {
    throw new AppError("invalid_grant", "refresh_token 无效。");
  }
  if (refresh.clientId !== client.clientId) {
    throw new AppError("invalid_grant", "refresh_token 不属于该客户端。");
  }
  if (refresh.consumedAt) {
    // 重放检测：先提交撤销，再返回错误，避免撤销随事务回滚。
    await revokeFamily(deps, refresh.familyId);
    throw new AppError("invalid_grant", "refresh_token 已被使用。");
  }
  if (refresh.revokedAt || refresh.expiresAt.getTime() <= deps.now().getTime()) {
    throw new AppError("invalid_grant", "refresh_token 已失效。");
  }
  const authorization = await deps.transactions.read((tx) =>
    deps.oauth.findAuthorization(tx, refresh.authorizationId)
  );
  if (!authorization || authorization.revokedAt || authorization.supersededAt) {
    throw new AppError("invalid_grant", "授权已失效。");
  }
  if (!scopesCover(authorization.scopes, refresh.scopes)) {
    throw new AppError("invalid_grant", "授权范围已失效。");
  }

  // 原子消费 + 签发；并发重放（consumeToken 未命中）时先提交撤销再报错。
  let replayed = false;
  try {
    return await deps.transactions.run(async (tx) => {
      const consumed = await deps.oauth.consumeToken(tx, refresh.tokenHash);
      if (!consumed) {
        replayed = true;
        throw new AppError("invalid_grant", "refresh_token 已被使用。");
      }
      // 继承 family 绝对过期，刷新不顺延。
      return issueTokens(deps, tx, authorization, client, refresh.scopes, refresh.familyId, refresh.expiresAt);
    });
  } catch (error) {
    if (replayed) await revokeFamily(deps, refresh.familyId);
    throw error;
  }
}

export async function exchangeToken(deps: OAuthDependencies, input: TokenRequest): Promise<TokenResult> {
  if (input.grant_type === "authorization_code") {
    return deps.transactions.run((tx) => exchangeCode(deps, tx, input));
  }
  if (input.grant_type === "refresh_token") {
    return refreshToken(deps, input);
  }
  throw new AppError("unsupported_grant_type", "不支持的 grant_type。");
}
