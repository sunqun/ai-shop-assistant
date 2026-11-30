import type { TransactionContext } from "@/lib/ports/transaction";

export type OAuthClientRecord = {
  clientId: string;
  ownerUserid: string;
  name: string;
  clientSecretHash: string;
  redirectUri: string;
  allowedScopes: string[];
  revokedAt: Date | null;
};

export type OAuthAuthorizationRecord = {
  authorizationId: string;
  clientId: string;
  userid: string;
  scopes: string[];
  isCurrent: boolean;
  revokedAt: Date | null;
  supersededAt: Date | null;
};

export type OAuthTokenRecord = {
  tokenHash: string;
  tokenType: "ACCESS" | "REFRESH";
  familyId: string;
  authorizationId: string;
  userid: string;
  clientId: string;
  scopes: string[];
  expiresAt: Date;
  consumedAt: Date | null;
  replacedByTokenHash: string | null;
  revokedAt: Date | null;
};

export type EnrollmentCodeRecord = {
  userid: string;
  expiresAt: Date;
  consumedAt: Date | null;
};

export type AuthorizationCodeRecord = {
  authorizationId: string;
  scopes: string[];
  codeChallenge: string;
  redirectUri: string;
  expiresAt: Date;
  consumedAt: Date | null;
};

export type InsertClientInput = {
  clientId: string;
  ownerUserid: string;
  name: string;
  clientSecretHash: string;
  redirectUri: string;
  allowedScopes: string[];
};

export type InsertAuthorizationInput = {
  authorizationId: string;
  clientId: string;
  userid: string;
  scopes: string[];
};

export type InsertTokenInput = {
  tokenHash: string;
  tokenType: "ACCESS" | "REFRESH";
  familyId: string;
  authorizationId: string;
  userid: string;
  clientId: string;
  scopes: string[];
  expiresAt: Date;
};

export type ActiveAccessToken = {
  userid: string;
  scopes: string[];
};

export type OAuthRepository = {
  lockUser(tx: TransactionContext, userid: string): Promise<boolean>;
  countEnrollmentCodes(tx: TransactionContext, userid: string, since: Date): Promise<number>;
  insertEnrollmentCode(tx: TransactionContext, codeHash: string, userid: string, expiresAt: Date): Promise<void>;
  findEnrollmentCode(tx: TransactionContext, codeHash: string): Promise<EnrollmentCodeRecord | null>;
  consumeEnrollmentCode(tx: TransactionContext, codeHash: string): Promise<boolean>;

  insertClient(tx: TransactionContext, input: InsertClientInput): Promise<void>;
  findClient(tx: TransactionContext, clientId: string): Promise<OAuthClientRecord | null>;
  lockClient(tx: TransactionContext, clientId: string): Promise<OAuthClientRecord | null>;
  revokeClient(tx: TransactionContext, clientId: string): Promise<void>;

  insertAuthorization(tx: TransactionContext, input: InsertAuthorizationInput): Promise<void>;
  findAuthorization(tx: TransactionContext, authorizationId: string): Promise<OAuthAuthorizationRecord | null>;
  findCurrentAuthorization(tx: TransactionContext, clientId: string, userid: string): Promise<OAuthAuthorizationRecord | null>;
  supersedeAuthorization(tx: TransactionContext, authorizationId: string): Promise<void>;
  revokeAuthorization(tx: TransactionContext, authorizationId: string): Promise<void>;

  insertAuthorizationCode(tx: TransactionContext, codeHash: string, authorizationId: string, codeChallenge: string, redirectUri: string, expiresAt: Date, scopes: string[]): Promise<void>;
  findAuthorizationCode(tx: TransactionContext, codeHash: string): Promise<AuthorizationCodeRecord | null>;
  consumeAuthorizationCode(tx: TransactionContext, codeHash: string): Promise<boolean>;

  insertToken(tx: TransactionContext, input: InsertTokenInput): Promise<void>;
  findToken(tx: TransactionContext, tokenHash: string): Promise<OAuthTokenRecord | null>;
  consumeToken(tx: TransactionContext, tokenHash: string): Promise<boolean>;
  revokeTokenFamily(tx: TransactionContext, familyId: string): Promise<void>;
  revokeTokensByAuthorization(tx: TransactionContext, authorizationId: string): Promise<void>;
  revokeCodesByAuthorization(tx: TransactionContext, authorizationId: string): Promise<void>;

  findActiveAccessToken(tx: TransactionContext, tokenHash: string): Promise<ActiveAccessToken | null>;
};
