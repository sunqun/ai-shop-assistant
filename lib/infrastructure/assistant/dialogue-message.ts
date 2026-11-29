import { handleAssistantMessage } from "@/lib/agent/dialogue-agent";
import type { AssistantMessagePort } from "@/lib/ports/assistant-message";
import type { AssistantMessageResult } from "@/lib/application/assistant/dialogue-types";
import { catalogRepository } from "@/lib/infrastructure/catalog/catalog-repository";

export const assistantMessageAgentAdapter: AssistantMessagePort<AssistantMessageResult> = {
  handle: (input) => handleAssistantMessage(input, { catalog: catalogRepository }),
};
