import { resolveAssistantIntent } from "@/lib/intent";
import { invokeAgentTool } from "@/lib/agent/tool-registry";
import { appendTurn, getOrCreateSession, updateSessionContext } from "@/lib/infrastructure/assistant/session-store";
import type { AssistantSearchDependencies } from "@/lib/ports/assistant-search";
import { catalogRepository } from "@/lib/infrastructure/catalog/catalog-repository";

export const assistantSearchDependencies: AssistantSearchDependencies = {
  session: { getOrCreateSession, appendTurn, updateSessionContext },
  resolveIntent: (query, history, context) =>
    resolveAssistantIntent(query, history, context, { catalog: catalogRepository }),
  searchCatalog: (input) => invokeAgentTool("search_products", input),
};
