import type {
  AssistantSearchInput,
  AssistantSearchPort,
  AssistantSearchResult,
} from "@/lib/ports/assistant-search";

export function createAssistantSearchUseCase(port: AssistantSearchPort) {
  return {
    search(input: AssistantSearchInput): Promise<AssistantSearchResult> {
      return port.search(input);
    },
  };
}
