import type { CatalogProduct, ProductSearchIntent, ProductSearchPage } from "@/lib/domain/catalog/types";
import type { ClarificationContext } from "@/lib/domain/assistant/clarification";
import type { DialogueContext, IntentHistoryTurn, IntentResolution, SearchResolution, IntentRouting } from "@/lib/intent/type";

export type AssistantSearchInput = {
  query: string;
  pageSize: number;
  cursor?: string;
  sessionId?: string;
  prepared?: SearchResolution;
  includeAlternatives?: boolean;
};

export type AssistantCatalogSearchPage = ProductSearchPage & {
  clarificationContext?: ClarificationContext;
};

export type AssistantSearchResult =
  | {
      ok: true;
      data: {
        products: CatalogProduct[];
        nextCursor?: string | null;
        clarification?: string;
        differences?: ProductSearchPage["differences"];
        clarificationContext?: ClarificationContext;
      };
      intent: ProductSearchIntent;
      routing: IntentRouting;
      intentSummary?: string;
      reply?: string;
      sessionId: string;
    }
  | { ok: false; code: string; message: string; retryable?: boolean };

export interface AssistantSearchPort {
  search(input: AssistantSearchInput): Promise<AssistantSearchResult>;
}

export type AssistantSearchSession = {
  getOrCreateSession(sessionId?: string): {
    sessionId: string;
    turns: IntentHistoryTurn[];
    context?: DialogueContext;
  };
  appendTurn(sessionId: string, turn: IntentHistoryTurn): void;
  updateSessionContext(sessionId: string, context: DialogueContext): void;
};

export type AssistantSearchDependencies = {
  session: AssistantSearchSession;
  resolveIntent: (
    query: string,
    history: IntentHistoryTurn[],
    context?: DialogueContext
  ) => Promise<IntentResolution>;
  searchCatalog: (input: {
    intent: ProductSearchIntent;
    pageSize: number;
    cursor?: string;
    includeAlternatives?: boolean;
  }) => Promise<AssistantCatalogSearchPage>;
};
