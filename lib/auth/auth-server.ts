import "server-only";
import { timingSafeEqual } from "node:crypto";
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

const MCP_AUTH_HEADER = "x-mcp-auth-token";

function mcpAuthToken(): string {
  return process.env.MCP_AUTH_TOKEN?.trim() ?? "";
}

// 校验来自 ai-shop-mcp 的服务端凭证；该值只存在于 MCP 服务端与商城服务端，
// 浏览器侧不会持有，因此首页助手无法自报 MCP 来源。未配置时一律拒绝，避免误放 C 资格。
export function isMcpAuthorized(request: Request): boolean {
  const expected = mcpAuthToken();
  if (!expected) return false;
  const provided = request.headers.get(MCP_AUTH_HEADER);
  if (!provided) return false;
  const providedBytes = Buffer.from(provided);
  const expectedBytes = Buffer.from(expected);
  return (
    providedBytes.length === expectedBytes.length &&
    timingSafeEqual(providedBytes, expectedBytes)
  );
}
