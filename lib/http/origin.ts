import "server-only";

// 校验请求来源是否同源，用于依赖会话 Cookie 的变更端点做 CSRF 防护。
// 现代浏览器跨站请求必带 Sec-Fetch-Site: cross-site；携带 Origin 时须与 Host 一致。
export function isSameOrigin(request: Request): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
