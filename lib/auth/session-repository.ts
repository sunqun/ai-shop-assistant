import type { RowDataPacket } from "mysql2/promise";
import { createHash, randomBytes } from "node:crypto";
import { getDbPool } from "@/lib/repository/db";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

type SessionRow = RowDataPacket & {
  userid: string;
  expires_at: Date;
};

export type SessionRecord = {
  sessionId: string;
  userid: string;
  expiresAt: Date;
};

function mapSession(row: SessionRow, sessionId: string): SessionRecord {
  return {
    sessionId,
    userid: row.userid,
    expiresAt: row.expires_at,
  };
}

function hashSessionId(sessionId: string): string {
  return createHash("sha256").update(sessionId).digest("hex");
}

export async function createSession(userid: string): Promise<SessionRecord> {
  const sessionId = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);
  await getDbPool().execute(
    "INSERT INTO user_sessions (token_hash, userid, expires_at) VALUES (?, ?, ?)",
    [hashSessionId(sessionId), userid, expiresAt]
  );
  return { sessionId, userid, expiresAt };
}

export async function findActiveSession(sessionId: string): Promise<SessionRecord | null> {
  const [rows] = await getDbPool().execute<SessionRow[]>(
    "SELECT userid, expires_at FROM user_sessions WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > CURRENT_TIMESTAMP(3) LIMIT 1",
    [hashSessionId(sessionId)]
  );
  if (!rows.length) return null;
  return mapSession(rows[0], sessionId);
}

export async function revokeSession(sessionId: string): Promise<void> {
  await getDbPool().execute(
    "UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP(3) WHERE token_hash = ? AND revoked_at IS NULL",
    [hashSessionId(sessionId)]
  );
}
