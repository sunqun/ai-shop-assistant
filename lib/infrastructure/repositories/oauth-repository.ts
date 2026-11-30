import "server-only";
import type { RowDataPacket, ResultSetHeader } from "mysql2/promise";
import { transactionConnection } from "@/lib/infrastructure/transaction";
import { jsonValue } from "./commerce-mapping";
import type {
  OAuthRepository,
  OAuthClientRecord,
  OAuthAuthorizationRecord,
  OAuthTokenRecord,
  EnrollmentCodeRecord,
  AuthorizationCodeRecord,
  ActiveAccessToken,
  InsertClientInput,
  InsertAuthorizationInput,
  InsertTokenInput,
} from "@/lib/ports/repositories/oauth-repository";

function mapScopes(value: unknown): string[] {
  return jsonValue<string[]>(value as string | string[]);
}

function mapClient(row: RowDataPacket): OAuthClientRecord {
  return {
    clientId: String(row.client_id),
    ownerUserid: String(row.owner_userid),
    name: String(row.name),
    clientSecretHash: String(row.client_secret_hash),
    redirectUri: String(row.redirect_uri),
    allowedScopes: mapScopes(row.allowed_scopes),
    revokedAt: row.revoked_at instanceof Date ? row.revoked_at : null,
  };
}

function mapAuthorization(row: RowDataPacket): OAuthAuthorizationRecord {
  return {
    authorizationId: String(row.authorization_id),
    clientId: String(row.client_id),
    userid: String(row.userid),
    scopes: mapScopes(row.scopes),
    isCurrent: row.is_current === 1,
    revokedAt: row.revoked_at instanceof Date ? row.revoked_at : null,
    supersededAt: row.superseded_at instanceof Date ? row.superseded_at : null,
  };
}

function mapToken(row: RowDataPacket): OAuthTokenRecord {
  return {
    tokenHash: String(row.token_hash),
    tokenType: row.token_type as "ACCESS" | "REFRESH",
    familyId: String(row.family_id),
    authorizationId: String(row.authorization_id),
    userid: String(row.userid),
    clientId: String(row.client_id),
    scopes: mapScopes(row.scopes),
    expiresAt: row.expires_at as Date,
    consumedAt: row.consumed_at instanceof Date ? row.consumed_at : null,
    replacedByTokenHash: row.replaced_by_token_hash == null ? null : String(row.replaced_by_token_hash),
    revokedAt: row.revoked_at instanceof Date ? row.revoked_at : null,
  };
}

export const oauthRepository: OAuthRepository = {
  async lockUser(tx, userid) {
    const [rows] = await transactionConnection(tx).execute<RowDataPacket[]>(
      "SELECT userid FROM users WHERE userid = ? FOR UPDATE",
      [userid]
    );
    return rows.length === 1;
  },
  async countEnrollmentCodes(tx, userid, since) {
    const [rows] = await transactionConnection(tx).execute<RowDataPacket[]>(
      "SELECT COUNT(*) AS count FROM oauth_enrollment_codes WHERE userid = ? AND created_at >= ?",
      [userid, since]
    );
    return Number(rows[0].count);
  },
  async insertEnrollmentCode(tx, codeHash, userid, expiresAt) {
    await transactionConnection(tx).execute(
      "INSERT INTO oauth_enrollment_codes (code_hash, userid, expires_at) VALUES (?, ?, ?)",
      [codeHash, userid, expiresAt]
    );
  },
  async findEnrollmentCode(tx, codeHash) {
    const [rows] = await transactionConnection(tx).execute<RowDataPacket[]>(
      "SELECT userid, expires_at, consumed_at FROM oauth_enrollment_codes WHERE code_hash = ? LIMIT 1",
      [codeHash]
    );
    if (!rows.length) return null;
    const row = rows[0];
    const record: EnrollmentCodeRecord = {
      userid: String(row.userid),
      expiresAt: row.expires_at as Date,
      consumedAt: row.consumed_at instanceof Date ? row.consumed_at : null,
    };
    return record;
  },
  async consumeEnrollmentCode(tx, codeHash) {
    const [result] = await transactionConnection(tx).execute<ResultSetHeader>(
      "UPDATE oauth_enrollment_codes SET consumed_at = CURRENT_TIMESTAMP(3) WHERE code_hash = ? AND consumed_at IS NULL",
      [codeHash]
    );
    return result.affectedRows === 1;
  },

  async insertClient(tx, input: InsertClientInput) {
    await transactionConnection(tx).execute(
      "INSERT INTO mcp_clients (client_id, owner_userid, name, client_secret_hash, redirect_uri, allowed_scopes) VALUES (?, ?, ?, ?, ?, ?)",
      [
        input.clientId,
        input.ownerUserid,
        input.name,
        input.clientSecretHash,
        input.redirectUri,
        JSON.stringify(input.allowedScopes),
      ]
    );
  },
  async findClient(tx, clientId) {
    const [rows] = await transactionConnection(tx).execute<RowDataPacket[]>(
      "SELECT client_id, owner_userid, name, client_secret_hash, redirect_uri, allowed_scopes, revoked_at FROM mcp_clients WHERE client_id = ? LIMIT 1",
      [clientId]
    );
    return rows.length ? mapClient(rows[0]) : null;
  },
  async lockClient(tx, clientId) {
    const [rows] = await transactionConnection(tx).execute<RowDataPacket[]>(
      "SELECT client_id, owner_userid, name, client_secret_hash, redirect_uri, allowed_scopes, revoked_at FROM mcp_clients WHERE client_id = ? FOR UPDATE",
      [clientId]
    );
    return rows.length ? mapClient(rows[0]) : null;
  },
  async revokeClient(tx, clientId) {
    await transactionConnection(tx).execute(
      "UPDATE mcp_clients SET revoked_at = CURRENT_TIMESTAMP(3) WHERE client_id = ? AND revoked_at IS NULL",
      [clientId]
    );
  },

  async insertAuthorization(tx, input: InsertAuthorizationInput) {
    await transactionConnection(tx).execute(
      "INSERT INTO oauth_authorizations (authorization_id, client_id, userid, scopes, is_current) VALUES (?, ?, ?, ?, 1)",
      [input.authorizationId, input.clientId, input.userid, JSON.stringify(input.scopes)]
    );
  },
  async findAuthorization(tx, authorizationId) {
    const [rows] = await transactionConnection(tx).execute<RowDataPacket[]>(
      "SELECT authorization_id, client_id, userid, scopes, is_current, revoked_at, superseded_at FROM oauth_authorizations WHERE authorization_id = ? LIMIT 1",
      [authorizationId]
    );
    return rows.length ? mapAuthorization(rows[0]) : null;
  },
  async findCurrentAuthorization(tx, clientId, userid) {
    const [rows] = await transactionConnection(tx).execute<RowDataPacket[]>(
      "SELECT authorization_id, client_id, userid, scopes, is_current, revoked_at, superseded_at FROM oauth_authorizations WHERE client_id = ? AND userid = ? AND is_current = 1 LIMIT 1",
      [clientId, userid]
    );
    return rows.length ? mapAuthorization(rows[0]) : null;
  },
  async supersedeAuthorization(tx, authorizationId) {
    await transactionConnection(tx).execute(
      "UPDATE oauth_authorizations SET is_current = NULL, superseded_at = CURRENT_TIMESTAMP(3) WHERE authorization_id = ? AND is_current = 1",
      [authorizationId]
    );
  },
  async revokeAuthorization(tx, authorizationId) {
    await transactionConnection(tx).execute(
      "UPDATE oauth_authorizations SET is_current = NULL, revoked_at = CURRENT_TIMESTAMP(3) WHERE authorization_id = ? AND revoked_at IS NULL",
      [authorizationId]
    );
  },

  async insertAuthorizationCode(tx, codeHash, authorizationId, codeChallenge, redirectUri, expiresAt, scopes) {
    await transactionConnection(tx).execute(
      "INSERT INTO oauth_authorization_codes (code_hash, authorization_id, code_challenge, redirect_uri, expires_at, scopes) VALUES (?, ?, ?, ?, ?, ?)",
      [codeHash, authorizationId, codeChallenge, redirectUri, expiresAt, JSON.stringify(scopes)]
    );
  },
  async findAuthorizationCode(tx, codeHash) {
    const [rows] = await transactionConnection(tx).execute<RowDataPacket[]>(
      "SELECT authorization_id, scopes, code_challenge, redirect_uri, expires_at, consumed_at FROM oauth_authorization_codes WHERE code_hash = ? LIMIT 1",
      [codeHash]
    );
    if (!rows.length) return null;
    const row = rows[0];
    const record: AuthorizationCodeRecord = {
      authorizationId: String(row.authorization_id),
      scopes: mapScopes(row.scopes),
      codeChallenge: String(row.code_challenge),
      redirectUri: String(row.redirect_uri),
      expiresAt: row.expires_at as Date,
      consumedAt: row.consumed_at instanceof Date ? row.consumed_at : null,
    };
    return record;
  },
  async consumeAuthorizationCode(tx, codeHash) {
    const [result] = await transactionConnection(tx).execute<ResultSetHeader>(
      "UPDATE oauth_authorization_codes SET consumed_at = CURRENT_TIMESTAMP(3) WHERE code_hash = ? AND consumed_at IS NULL",
      [codeHash]
    );
    return result.affectedRows === 1;
  },

  async insertToken(tx, input: InsertTokenInput) {
    await transactionConnection(tx).execute(
      "INSERT INTO oauth_tokens (token_hash, token_type, family_id, authorization_id, userid, client_id, scopes, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [
        input.tokenHash,
        input.tokenType,
        input.familyId,
        input.authorizationId,
        input.userid,
        input.clientId,
        JSON.stringify(input.scopes),
        input.expiresAt,
      ]
    );
  },
  async findToken(tx, tokenHash) {
    const [rows] = await transactionConnection(tx).execute<RowDataPacket[]>(
      "SELECT token_hash, token_type, family_id, authorization_id, userid, client_id, scopes, expires_at, consumed_at, replaced_by_token_hash, revoked_at FROM oauth_tokens WHERE token_hash = ? LIMIT 1",
      [tokenHash]
    );
    return rows.length ? mapToken(rows[0]) : null;
  },
  async consumeToken(tx, tokenHash) {
    const [result] = await transactionConnection(tx).execute<ResultSetHeader>(
      "UPDATE oauth_tokens SET consumed_at = CURRENT_TIMESTAMP(3) WHERE token_hash = ? AND consumed_at IS NULL AND revoked_at IS NULL",
      [tokenHash]
    );
    return result.affectedRows === 1;
  },
  async revokeTokenFamily(tx, familyId) {
    await transactionConnection(tx).execute(
      "UPDATE oauth_tokens SET revoked_at = CURRENT_TIMESTAMP(3) WHERE family_id = ? AND revoked_at IS NULL",
      [familyId]
    );
  },
  async revokeTokensByAuthorization(tx, authorizationId) {
    await transactionConnection(tx).execute(
      "UPDATE oauth_tokens SET revoked_at = CURRENT_TIMESTAMP(3) WHERE authorization_id = ? AND revoked_at IS NULL",
      [authorizationId]
    );
  },
  async revokeCodesByAuthorization(tx, authorizationId) {
    await transactionConnection(tx).execute(
      "UPDATE oauth_authorization_codes SET consumed_at = CURRENT_TIMESTAMP(3) WHERE authorization_id = ? AND consumed_at IS NULL",
      [authorizationId]
    );
  },

  async findActiveAccessToken(tx, tokenHash) {
    const [rows] = await transactionConnection(tx).execute<RowDataPacket[]>(
      `SELECT t.userid, t.scopes
       FROM oauth_tokens t
       JOIN oauth_authorizations a ON a.authorization_id = t.authorization_id
       JOIN mcp_clients c ON c.client_id = t.client_id
       WHERE t.token_hash = ?
         AND t.token_type = 'ACCESS'
         AND t.expires_at > CURRENT_TIMESTAMP(3)
         AND t.revoked_at IS NULL
         AND a.revoked_at IS NULL
         AND a.superseded_at IS NULL
         AND c.revoked_at IS NULL
       LIMIT 1`,
      [tokenHash]
    );
    if (!rows.length) return null;
    const record: ActiveAccessToken = {
      userid: String(rows[0].userid),
      scopes: mapScopes(rows[0].scopes),
    };
    return record;
  },
};
