import { makeIntentSummary } from "@/lib/intent";
import { searchProductsForAgent } from "@/lib/agent/search-products-agent";
import type { AssistantSearchPort } from "@/lib/ports/assistant-search";

export const assistantSearchAgentAdapter: AssistantSearchPort = {
  async search({ query, pageSize, cursor, sessionId }) {
    const result = await searchProductsForAgent(query, pageSize, cursor, sessionId);
    if (!result.ok) return result;
    return {
      ok: true,
      data: {
        products: result.data.products,
        nextCursor: result.data.nextCursor,
        clarification: result.data.clarification,
        clarificationContext: result.data.clarificationContext,
      },
      intentSummary: result.reply ?? makeIntentSummary(result.intent),
      routing: result.routing,
      reply: result.reply,
      sessionId: result.sessionId,
    };
  },
};
