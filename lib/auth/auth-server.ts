import "server-only";
import { cookies } from "next/headers";
import {
  createSession,
  findActiveSession,
  revokeSession,
} from "@/lib/infrastructure/repositories/session-repository";

const COOKIE_NAME = "ai_shop_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 7;

type SessionPayload = { userid: string; exp: number };

export async function readSession(): Promise<SessionPayload | null> {
  const value = (await cookies()).get(COOKIE_NAME)?.value;
  if (!value) return null;
  try {
    const session = await findActiveSession(value);
    if (!session) return null;
    return { userid: session.userid, exp: Math.floor(session.expiresAt.getTime() / 1000) };
  } catch {
    return null;
  }
}

export async function setSession(userid: string): Promise<void> {
  const { sessionId } = await createSession(userid);
  (await cookies()).set(
    COOKIE_NAME,
    sessionId,
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_MAX_AGE,
    }
  );
}

export async function clearSession(): Promise<void> {
  const sessionId = (await cookies()).get(COOKIE_NAME)?.value;
  if (sessionId) await revokeSession(sessionId);
  (await cookies()).set(COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
