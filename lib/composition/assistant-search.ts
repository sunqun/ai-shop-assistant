import "server-only";
import { createAssistantSearchUseCase } from "@/lib/application/assistant/search-products";
import { resolveAssistantIntent } from "@/lib/intent";
import {
  appendTurn,
  getOrCreateSession,
  updateSessionContext,
} from "@/lib/infrastructure/assistant/session-store";
import { catalogUseCases } from "./catalog";

export const assistantSearchUseCase = createAssistantSearchUseCase({
  session: { getOrCreateSession, appendTurn, updateSessionContext },
  resolveIntent: (query, history, context) =>
    resolveAssistantIntent(query, history, context, { catalog: catalogUseCases }),
  searchCatalog: async (input) => {
    const result = input.includeAlternatives
      ? await catalogUseCases.searchForShoppingAssistant(input.intent)
      : await catalogUseCases.searchForAssistant(input.intent, input.pageSize, input.cursor);
    const { clarificationData, ...data } = result;
    return {
      ...data,
      ...(clarificationData ? { clarificationContext: clarificationData } : {}),
    };
  },
});
