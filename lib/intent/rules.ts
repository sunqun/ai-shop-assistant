/** 精确命令和商品名称或别名的唯一匹配规则：不做任意自然语言提词。 */
import { normalizeCommandText } from "@/lib/common/text";
import type { IntentCatalogLookup } from "@/lib/ports/intent-catalog";
import { CATALOG_SEARCH_PREFIXES, matchExactCommand } from "./commands";
import type { IntentRouting, SearchResolution } from "./type";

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

export async function routeExactCatalogSubject(
  query: string,
  lookup?: IntentCatalogLookup
): Promise<SearchResolution | undefined> {
  const text = normalizeCommandText(query);
  const prefix = CATALOG_SEARCH_PREFIXES.find((item) => text.startsWith(item));
  const subject = (prefix ? text.slice(prefix.length) : text).trim();
  if (
    subject.length < 2 ||
    subject.length > 60 ||
    /[，,。；;、？?\n]/u.test(subject) ||
    ["它", "那个", "那個", "这个", "這個", "这款", "這款", "刚才那个", "剛才那個"].includes(subject)
  )
    return undefined;
  if (!lookup) return undefined;
  try {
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
