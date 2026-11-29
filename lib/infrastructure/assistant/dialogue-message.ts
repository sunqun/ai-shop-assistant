import { handleAssistantMessage } from "@/lib/agent/dialogue-agent";
import type { AssistantMessagePort } from "@/lib/ports/assistant-message";
import type { AssistantMessageResult } from "@/lib/agent/dialogue-agent";

export const assistantMessageAgentAdapter: AssistantMessagePort<AssistantMessageResult> = {
  handle: (input) => handleAssistantMessage(input),
};
