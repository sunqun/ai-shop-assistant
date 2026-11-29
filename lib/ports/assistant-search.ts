export type AssistantSearchInput = {
  query: string;
  pageSize: number;
  cursor?: string;
  sessionId?: string;
};

export type AssistantSearchResult =
  | {
      ok: true;
      data: {
        products: unknown[];
        nextCursor?: string | null;
        clarification?: string;
        clarificationContext?: unknown;
      };
      intentSummary?: string;
      routing?: unknown;
      reply?: string;
      sessionId: string;
    }
  | { ok: false; code: string; message: string; retryable?: boolean };

export interface AssistantSearchPort {
  search(input: AssistantSearchInput): Promise<AssistantSearchResult>;
}
