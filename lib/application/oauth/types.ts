import type { TransactionPort } from "@/lib/ports/transaction";
import type { OAuthRepository } from "@/lib/ports/repositories/oauth-repository";

export type OAuthCrypto = {
  tokenHash: (token: string) => string;
  verifyClientSecret: (hash: string, secret: string) => boolean;
  verifyCodeChallenge: (verifier: string, challenge: string) => boolean;
  randomToken: () => string;
  randomId: () => string;
};

export type OAuthDependencies = {
  oauth: OAuthRepository;
  transactions: TransactionPort;
  now: () => Date;
  crypto: OAuthCrypto;
};

export type AdminDependencies = OAuthDependencies & {
  isAdmin: (userid: string) => boolean;
};
