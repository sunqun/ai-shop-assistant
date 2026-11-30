import { AppError } from "@/lib/errors";
import { authenticateClient } from "./client-auth";
import type { OAuthDependencies, AdminDependencies } from "./types";

// 用户撤销某实例授权（浏览器 session + 归属校验在 HTTP 层完成）。
export async function revokeUserAuthorization(
  deps: OAuthDependencies,
  userid: string,
  clientId: string
): Promise<void> {
  return deps.transactions.run(async (tx) => {
    if (!(await deps.oauth.lockClient(tx, clientId))) return;
    const auth = await deps.oauth.findCurrentAuthorization(tx, clientId, userid);
    if (!auth) return;
    await deps.oauth.revokeAuthorization(tx, auth.authorizationId);
    await deps.oauth.revokeTokensByAuthorization(tx, auth.authorizationId);
    await deps.oauth.revokeCodesByAuthorization(tx, auth.authorizationId);
  });
}

// 实例自撤指定授权（client 认证 + 归属校验）。
export async function revokeInstanceAuthorization(
  deps: OAuthDependencies,
  input: { clientId: string; clientSecret: string; token: string }
): Promise<void> {
  return deps.transactions.run(async (tx) => {
    await deps.oauth.lockClient(tx, input.clientId);
    await authenticateClient(deps, tx, input.clientId, input.clientSecret);
    const token = await deps.oauth.findToken(tx, deps.crypto.tokenHash(input.token));
    if (!token) return;
    if (token.clientId !== input.clientId) {
      throw new AppError("invalid_grant", "授权不属于该客户端。");
    }
    await deps.oauth.revokeAuthorization(tx, token.authorizationId);
    await deps.oauth.revokeTokensByAuthorization(tx, token.authorizationId);
    await deps.oauth.revokeCodesByAuthorization(tx, token.authorizationId);
  });
}

// 商城禁用实例（管理员）。
export async function disableClient(
  deps: AdminDependencies,
  userid: string,
  clientId: string
): Promise<void> {
  if (!deps.isAdmin(userid)) throw new AppError("FORBIDDEN", "无实例管理权限。");
  return deps.transactions.run(async (tx) => {
    await deps.oauth.revokeClient(tx, clientId);
  });
}
