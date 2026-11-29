import { resolveAssistantIntent } from "@/lib/intent";
import { invokeAgentTool } from "@/lib/agent/tool-registry";
import { appendTurn, getOrCreateSession, updateSessionContext } from "@/lib/infrastructure/assistant/session-store";
import type { AssistantSearchDependencies } from "@/lib/ports/assistant-search";

export const assistantSearchDependencies: AssistantSearchDependencies = {
  session: { getOrCreateSession, appendTurn, updateSessionContext },
  resolveIntent: resolveAssistantIntent,
  searchCatalog: (input) => invokeAgentTool("search_products", input),
};
