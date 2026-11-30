import { assistantSearchUseCase } from "@/lib/composition/assistant-search";
import type { AssistantSearchResult } from "@/lib/ports/assistant-search";
import type { SearchResolution } from "@/lib/intent/type";

export type ProductAgentResult = AssistantSearchResult;

// Agent 入口保留稳定调用契约；实际搜索编排统一由 assistant application use case 执行。
export function searchProductsForAgent(
  query: string,
  pageSize: number,
  cursor?: string,
  sessionId?: string,
  prepared?: SearchResolution,
  includeAlternatives = false
): Promise<ProductAgentResult> {
  return assistantSearchUseCase.search({
    query,
    pageSize,
    cursor,
    sessionId,
    prepared,
    includeAlternatives,
  });
}
