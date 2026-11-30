import { assistantMessageUseCase } from "@/lib/composition/assistant-message";
export type { AssistantMessageInput, AssistantMessageResult } from "@/lib/application/assistant/dialogue-types";
export const handleAssistantMessage = assistantMessageUseCase.handle;
