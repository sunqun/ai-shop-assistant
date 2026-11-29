import type { RowDataPacket } from "mysql2/promise";
import { createHash, randomBytes } from "node:crypto";
import { getDbPool } from "@/lib/infrastructure/db/pool";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

type SessionRow = RowDataPacket & { userid: string; expires_at: Date };

export type ActiveSession = { userid: string; expiresAt: Date };

function tokenHash(sessionId: string): string {
  return createHash("sha256").update(sessionId).digest("hex");
}

export async function createSession(userid: string): Promise<{ sessionId: string }> {
  const sessionId = randomBytes(32).toString("base64url");
  await getDbPool().execute(
    `INSERT INTO user_sessions (token_hash, userid, expires_at) VALUES (?, ?, DATE_ADD(CURRENT_TIMESTAMP(3), INTERVAL ${SESSION_MAX_AGE_SECONDS} SECOND))`,
    [tokenHash(sessionId), userid]
  );
  return { sessionId };
}

export async function findActiveSession(sessionId: string): Promise<ActiveSession | null> {
  const [rows] = await getDbPool().execute<SessionRow[]>(
    "SELECT userid, expires_at FROM user_sessions WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > CURRENT_TIMESTAMP(3) LIMIT 1",
    [tokenHash(sessionId)]
  );
  return rows.length ? { userid: rows[0].userid, expiresAt: rows[0].expires_at } : null;
}

export async function revokeSession(sessionId: string): Promise<void> {
  await getDbPool().execute(
    "UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP(3) WHERE token_hash = ? AND revoked_at IS NULL",
    [tokenHash(sessionId)]
  );
}
