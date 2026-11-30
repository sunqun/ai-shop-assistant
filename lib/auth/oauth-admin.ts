import "server-only";

// 服务端配置的管理用户 ID 白名单；未配置时 fail-closed，一律拒绝。
export function isOAuthAdmin(userid: string): boolean {
  const raw = process.env.OAUTH_ADMIN_USERIDS?.trim() ?? "";
  if (!raw) return false;
  return raw.split(",").map((s) => s.trim()).filter(Boolean).includes(userid);
}
