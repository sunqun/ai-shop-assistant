/** 精确命令和商品名称或别名的唯一匹配规则：不做任意自然语言提词。 */
import { normalizeCommandText } from "@/lib/common/text";
import type { IntentCatalogLookup } from "@/lib/ports/intent-catalog";
import { CATALOG_SEARCH_PREFIXES, matchExactCommand } from "./commands";
import type { IntentRouting, SearchResolution } from "./type";

// 第 1 层规则：完整命令精确匹配（如「确认下单」「取消」），命中即短路，不进入后续层。
export function routeExactCommand(query: string): IntentRouting | undefined {
  const command = matchExactCommand(normalizeCommandText(query));
  return command
    ? {
        layer: "rule",
        engine: "rules",
        confidence: 1,
        reason:
          command.action === "analyze_reviews"
            ? "explicit_current_product_review_request"
            : "exact_command",
        ...command,
      }
    : undefined;
}

// 第 2 层规则：商品主体精确匹配（如「买 iPhone」），命中即短路，不进入后续层。
export async function routeExactCatalogSubject(
  query: string,
  lookup?: IntentCatalogLookup
): Promise<SearchResolution | undefined> {
  const text = normalizeCommandText(query);
  // 剥离「买 / 找 / 有没有」等语法前缀，剩余部分视为商品主体。
  const prefix = CATALOG_SEARCH_PREFIXES.find((item) => text.startsWith(item));
  const subject = (prefix ? text.slice(prefix.length) : text).trim();
  // 守卫：主体过短/过长、含标点、或是指代词（需结合上下文消解）都不做唯一匹配，交给下层模型解析。
  if (
    subject.length < 2 ||
    subject.length > 60 ||
    /[，,。；;、？?\n]/u.test(subject) ||
    ["它", "那个", "那個", "这个", "這個", "这款", "這款", "刚才那个", "剛才那個"].includes(subject)
  )
    return undefined;
  if (!lookup) return undefined;
  try {
    // 只有在商城商品/别名表中能唯一命中该主体时，才直接发起新搜索；查不到则交给模型层。
    const term = await lookup.findExactSubject(subject);
    if (!term) return undefined;
    return {
      intent: { keywords: [term], inStockOnly: false },
      routing: {
        layer: "rule",
        engine: "rules",
        action: "new_search",
        confidence: 1,
        reason: "unique_catalog_subject",
      },
    };
  } catch {
    return undefined;
  }
}
