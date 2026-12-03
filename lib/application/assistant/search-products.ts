import type {
  AssistantSearchInput,
  AssistantSearchDependencies,
  AssistantSearchPort,
  AssistantSearchResult,
} from "@/lib/ports/assistant-search";
import { emptyIntent, isEmptyIntent, makeIntentSummary } from "@/lib/intent/intent-utils";
import { isSearchResolution } from "@/lib/domain/assistant/intent-rules";
import { normalizeSearchConstraints } from "@/lib/intent/search-constraints";

export function createAssistantSearchUseCase(
  dependencies: AssistantSearchDependencies
): AssistantSearchPort {
  return {
    async search(input: AssistantSearchInput): Promise<AssistantSearchResult> {
      const session = dependencies.session.getOrCreateSession(input.sessionId);
      let parsed;
      try {
        parsed = input.prepared
          ? {
              intent: normalizeSearchConstraints(input.prepared.intent),
              routing: input.prepared.routing,
            }
          : await dependencies.resolveIntent(input.query, session.turns, session.context);
      } catch {
        return {
          ok: false,
          code: "INTENT_PARSE_UNAVAILABLE",
          message: "助手暂时无法理解这次查询，请稍后重试。",
          retryable: true,
        };
      }
      const intent = isSearchResolution(parsed) ? parsed.intent : emptyIntent();
      if (isEmptyIntent(intent)) {
        return {
          ok: true,
          intent,
          sessionId: session.sessionId,
          routing: parsed.routing,
          reply:
            parsed.reply ||
            "当前是商品搜索入口；查看进度、确认/取消或分析评论请使用 AI 助理对话入口。",
          data: { products: [], nextCursor: null },
        };
      }
      let data;
      try {
        data = await dependencies.searchCatalog({
          intent,
          pageSize: input.pageSize,
          cursor: input.cursor,
          ...(input.includeAlternatives ? { includeAlternatives: true } : {}),
        });
      } catch {
        return {
          ok: false,
          code: "CATALOG_QUERY_UNAVAILABLE",
          message: "暂时无法查询商品信息。",
          retryable: true,
        };
      }
      dependencies.session.appendTurn(session.sessionId, {
        query: input.query,
        intentSummary: makeIntentSummary(intent),
      });
      dependencies.session.updateSessionContext(session.sessionId, {
        product: data.products.find((product) => product.stock > 0),
        phase: data.clarification ? "needs_clarification" : "search",
        dialogue: {
          intent,
          routing: parsed.routing,
          unresolvedRequired: data.clarificationContext?.unresolvedRequired ?? [],
          unresolvedPreferences: data.clarificationContext?.unresolvedPreferences ?? [],
          pendingSlot: data.clarificationContext?.pendingSlot,
        },
      });
      return {
        ok: true,
        intent,
        sessionId: session.sessionId,
        routing: parsed.routing,
        intentSummary: makeIntentSummary(intent),
        reply: parsed.reply,
        data: data,
      };
    },
  };
}
