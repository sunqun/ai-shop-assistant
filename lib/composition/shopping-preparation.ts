import "server-only";
import { createShoppingPreparation } from "@/lib/application/shopping-tasks/prepare";
import { shoppingPreparationModel } from "@/lib/infrastructure/llm/shopping-preparation";
import { assistantSearchUseCase } from "./assistant-search";
import { cartUseCases } from "./cart";
import { quoteUseCases } from "./quotes";
export const runShoppingReAct = createShoppingPreparation({ search: assistantSearchUseCase.search, reconcile: cartUseCases.reconcile, quote: quoteUseCases.quote, model: shoppingPreparationModel });
export type { ShoppingFinal, ShoppingPreparationControl } from "@/lib/domain/shopping-tasks/preparation";
export { selectTopInStockProduct } from "@/lib/domain/shopping-tasks/select-product";
