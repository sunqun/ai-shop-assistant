import "server-only";
import { createAssistantMessageUseCase } from "@/lib/application/assistant/handle-message";
import { resolveAssistantIntent } from "@/lib/intent";
import { catalogUseCases } from "./catalog";
import { shoppingTaskUseCases } from "./shopping-task";
import { reviewAnalysisUseCase } from "./reviews";
export const assistantMessageUseCase = createAssistantMessageUseCase({
  tasks: shoppingTaskUseCases,
  reviews: reviewAnalysisUseCase,
  resolveIntent: (query, history, context) =>
    resolveAssistantIntent(query, history, context, { catalog: catalogUseCases }),
});
