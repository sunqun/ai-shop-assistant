import type { RowDataPacket } from "mysql2/promise";
import { randomUUID } from "node:crypto";
import { getDbPool } from "@/lib/infrastructure/db/pool";
import type { UserRepository, UserRecord } from "@/lib/ports/repositories/user-repository";

type UserRow = RowDataPacket & {
  userid: string;
  username: string;
  password_hash: string;
  is_authorized: number | boolean;
};

function mapUser(row: UserRow): UserRecord {
  return {
    userid: row.userid,
    username: row.username,
    passwordHash: row.password_hash,
    isAuthorized: Boolean(row.is_authorized),
  };
}

async function findByUsername(username: string): Promise<UserRecord | null> {
  const [rows] = await getDbPool().execute<UserRow[]>(
    "SELECT userid, username, password_hash, is_authorized FROM users WHERE username = ? LIMIT 1",
    [username]
  );
  return rows.length ? mapUser(rows[0]) : null;
}

async function findById(userid: string): Promise<UserRecord | null> {
  const [rows] = await getDbPool().execute<UserRow[]>(
    "SELECT userid, username, password_hash, is_authorized FROM users WHERE userid = ? LIMIT 1",
    [userid]
  );
  return rows.length ? mapUser(rows[0]) : null;
}

async function isAuthorized(userid: string): Promise<boolean> {
  const [rows] = await getDbPool().execute<Array<RowDataPacket & { is_authorized: number | boolean }>>(
    "SELECT is_authorized FROM users WHERE userid = ? LIMIT 1",
    [userid]
  );
  return rows.length > 0 && Boolean(rows[0].is_authorized);
}

async function create(
  username: string,
  passwordHash: string,
  authorizationConsent: boolean
): Promise<UserRecord> {
  const userid = randomUUID();
  await getDbPool().execute(
    "INSERT INTO users (userid, username, password_hash, is_authorized) VALUES (?, ?, ?, ?)",
    [userid, username, passwordHash, authorizationConsent]
  );
  const user = await findById(userid);
  if (!user) throw new Error("created user could not be loaded");
  return user;
}

async function authorize(userid: string): Promise<UserRecord | null> {
  await getDbPool().execute(
    "UPDATE users SET is_authorized = TRUE WHERE userid = ? AND is_authorized = FALSE",
    [userid]
  );
  return findById(userid);
}

export const userRepository: UserRepository & { isAuthorized: typeof isAuthorized } = {
  findByUsername, findById, create, authorize, isAuthorized,
};
