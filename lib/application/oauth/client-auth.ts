import { AppError } from "@/lib/errors";
import type { TransactionContext } from "@/lib/ports/transaction";
import type { OAuthClientRecord } from "@/lib/ports/repositories/oauth-repository";
import type { OAuthDependencies } from "./types";

export async function authenticateClient(
  deps: OAuthDependencies,
  tx: TransactionContext,
  clientId: string,
  clientSecret: string
): Promise<OAuthClientRecord> {
  const client = await deps.oauth.findClient(tx, clientId);
  if (!client || client.revokedAt) throw new AppError("invalid_client", "客户端不存在或已禁用。");
  if (!deps.crypto.verifyClientSecret(client.clientSecretHash, clientSecret)) {
    throw new AppError("invalid_client", "客户端认证失败。");
  }
  return client;
}
