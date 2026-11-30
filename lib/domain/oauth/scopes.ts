export const OAUTH_SCOPES = [
  "catalog:read",
  "reviews:read",
  "cart:write",
  "order:create",
  "payment_link:create",
] as const;

export type OAuthScope = (typeof OAUTH_SCOPES)[number];

// scope → 中文说明，用于授权确认页面向用户展示每个权限的含义。
export const SCOPE_LABELS: Record<OAuthScope, string> = {
  "catalog:read": "查看商品目录",
  "reviews:read": "查看商品评论",
  "cart:write": "管理购物车（加购商品）",
  "order:create": "创建订单（下单）",
  "payment_link:create": "生成支付链接",
};

export function isOAuthScope(value: string): value is OAuthScope {
  return (OAUTH_SCOPES as readonly string[]).includes(value);
}

// 规范化 scope 集合：去重 + 排序；大小写敏感，不做 lowercase。
export function normalizeScopes(scopes: string[]): string[] {
  return [...new Set(scopes)].sort();
}

// required 是否被 granted 覆盖。
export function scopesCover(granted: string[], required: string[]): boolean {
  const g = new Set(granted);
  return required.every((s) => g.has(s));
}
