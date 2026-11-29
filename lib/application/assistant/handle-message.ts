import type { AssistantMessageInput, AssistantMessagePort } from "@/lib/ports/assistant-message";

export function createAssistantMessageUseCase<TMessageResult>(
  port: AssistantMessagePort<TMessageResult>,
) {
  return {
    handle(input: AssistantMessageInput) {
      return port.handle(input);
    },
  };
}
