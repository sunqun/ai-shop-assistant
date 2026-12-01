import "server-only";
import { createAssistantMessageUseCase } from "@/lib/application/assistant/handle-message";
import { resolveAssistantIntent } from "@/lib/intent";
import { catalogUseCases } from "./catalog";
import { shoppingTaskUseCases } from "./shopping-task";
import { reviewAnalysisUseCase } from "./reviews";
import { flashSaleUseCases } from "./flash-sale";
export const assistantMessageUseCase = createAssistantMessageUseCase({
  tasks: shoppingTaskUseCases, reviews: reviewAnalysisUseCase,
  flashSale: flashSaleUseCases,
  resolveIntent: (query, history, context) => resolveAssistantIntent(query, history, context, { catalog: catalogUseCases }),
});
