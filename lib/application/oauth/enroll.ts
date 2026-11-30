import { AppError } from "@/lib/errors";
import { OAUTH_SCOPES } from "@/lib/domain/oauth/scopes";
import type { OAuthDependencies, AdminDependencies } from "./types";

const CODE_TTL_MS = 10 * 60 * 1000;
const ENROLLMENT_WINDOW_MS = 60 * 1000;
const ENROLLMENT_LIMIT = 5;

export async function issueEnrollmentCode(
  deps: AdminDependencies,
  userid: string
): Promise<{ code: string }> {
  if (!deps.isAdmin(userid)) throw new AppError("FORBIDDEN", "无实例登记权限。");
  const code = deps.crypto.randomToken();
  return deps.transactions.run(async (tx) => {
    if (!(await deps.oauth.lockUser(tx, userid))) throw new AppError("FORBIDDEN", "用户不存在。");
    const now = deps.now();
    const count = await deps.oauth.countEnrollmentCodes(tx, userid, new Date(now.getTime() - ENROLLMENT_WINDOW_MS));
    if (count >= ENROLLMENT_LIMIT) throw new AppError("RATE_LIMITED", "申请过于频繁，请稍后重试。");
    await deps.oauth.insertEnrollmentCode(
      tx,
      deps.crypto.tokenHash(code),
      userid,
      new Date(now.getTime() + CODE_TTL_MS)
    );
    return { code };
  });
}

export type EnrollClientInput = {
  code: string;
  name: string;
  redirectUri: string;
};

export type EnrollClientResult = {
  client_id: string;
  client_secret: string;
};

export async function enrollClient(
  deps: OAuthDependencies,
  input: EnrollClientInput
): Promise<EnrollClientResult> {
  return deps.transactions.run(async (tx) => {
    const record = await deps.oauth.findEnrollmentCode(tx, deps.crypto.tokenHash(input.code));
    if (!record || record.consumedAt || record.expiresAt.getTime() <= deps.now().getTime()) {
      throw new AppError("invalid_grant", "enrollment code 无效或已过期。");
    }
    const consumed = await deps.oauth.consumeEnrollmentCode(tx, deps.crypto.tokenHash(input.code));
    if (!consumed) throw new AppError("invalid_grant", "enrollment code 已被使用。");

    const clientId = deps.crypto.randomId();
    const clientSecret = deps.crypto.randomToken();
    await deps.oauth.insertClient(tx, {
      clientId,
      ownerUserid: record.userid,
      name: input.name,
      clientSecretHash: deps.crypto.tokenHash(clientSecret),
      redirectUri: input.redirectUri,
      allowedScopes: [...OAUTH_SCOPES],
    });
    return { client_id: clientId, client_secret: clientSecret };
  });
}
