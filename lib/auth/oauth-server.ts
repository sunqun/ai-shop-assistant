import "server-only";
import { tokenHash } from "./oauth-crypto";
import { oauthRepository } from "@/lib/infrastructure/repositories/oauth-repository";
import { transactions } from "@/lib/infrastructure/transaction";
import { readSession } from "./auth-server";
import type { OAuthScope } from "@/lib/domain/oauth/scopes";

export type OAuthAccessContext = {
  userid: string;
  scopes: string[];
};

export type BearerParseResult = { token: string | null; present: boolean };

// 解析 Authorization: Bearer（认证 scheme 大小写不敏感），区分「未携带」与「携带但令牌为空」。
export function parseBearer(request: Request): BearerParseResult {
  const header = request.headers.get("authorization")?.trim();
  if (!header) return { token: null, present: false };
  const parts = header.split(/\s+/);
  if (parts[0]?.toLowerCase() !== "bearer") return { token: null, present: false };
  const token = parts.slice(1).join(" ").trim();
  return { token: token || null, present: true };
}

// 解析并校验 Bearer access_token，返回可信 userid + scopes；无效返回 null。
export async function readOAuthAccess(request: Request): Promise<OAuthAccessContext | null> {
  const { token } = parseBearer(request);
  if (!token) return null;
  return transactions.read((tx) => oauthRepository.findActiveAccessToken(tx, tokenHash(token)));
}

export function hasScope(context: OAuthAccessContext, required: string): boolean {
  return context.scopes.includes(required);
}

// 解析 client_secret_basic（Authorization: Basic base64(client_id:client_secret)）。
export function parseBasicAuth(header: string | null): { clientId: string; clientSecret: string } | null {
  if (!header?.startsWith("Basic ")) return null;
  const decoded = Buffer.from(header.slice("Basic ".length), "base64").toString("utf8");
  const idx = decoded.indexOf(":");
  if (idx < 0) return null;
  return { clientId: decoded.slice(0, idx), clientSecret: decoded.slice(idx + 1) };
}

export type AssistantAuthContext =
  | { userid: string; mcpAuthorized: boolean }
  | { forbidden: true };

// 共享接口认证：有 Bearer 时只使用 Bearer（无效返回 null→401，scope 不足返回 forbidden→403），
// 不回退浏览器 Cookie；无 Bearer 时才使用浏览器会话。
export async function resolveAssistantContext(
  request: Request,
  requiredScope: OAuthScope
): Promise<AssistantAuthContext | null> {
  const { token, present } = parseBearer(request);
  if (present) {
    // 携带 Bearer 时只使用 Bearer；令牌为空或无效返回 401（null），不回退 Cookie。
    if (!token) return null;
    const access = await readOAuthAccess(request);
    if (!access) return null;
    if (!access.scopes.includes(requiredScope)) return { forbidden: true };
    return { userid: access.userid, mcpAuthorized: true };
  }
  const session = await readSession();
  if (!session) return null;
  return { userid: session.userid, mcpAuthorized: false };
}

export type OptionalScopeResult = "ok" | "unauthorized" | "forbidden";

// 公开读接口的可选 scope 校验：无 Bearer 时公开（ok），有 Bearer 时校验 scope。
export async function resolveOptionalScope(
  request: Request,
  requiredScope: OAuthScope
): Promise<OptionalScopeResult> {
  const { token, present } = parseBearer(request);
  if (!present) return "ok";
  if (!token) return "unauthorized";
  const access = await readOAuthAccess(request);
  if (!access) return "unauthorized";
  if (!access.scopes.includes(requiredScope)) return "forbidden";
  return "ok";
}
