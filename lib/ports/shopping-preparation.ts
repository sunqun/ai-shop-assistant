import type { AssistantSearchInput, AssistantSearchResult } from "@/lib/ports/assistant-search";
import type { ReconcileCartInput, ReconcileCartResult } from "@/lib/application/cart/types";
import type { QuoteInput, QuoteResult } from "@/lib/application/quotes/types";
import type { ShoppingFinal } from "@/lib/domain/shopping-tasks/preparation";
export type PreparationActions = {
  search_products(): Promise<unknown>;
  select_recommended_product(): Promise<unknown>;
  add_selected_to_cart(): Promise<unknown>;
  quote_cart(): Promise<unknown>;
  final_answer(result: ShoppingFinal): Promise<ShoppingFinal>;
};
export type ShoppingPreparationModel = {
  run(input: { query: string; requestedQuantity: number; signal: AbortSignal }, actions: PreparationActions): Promise<ShoppingFinal>;
};
export type ShoppingPreparationDependencies = {
  search(input: AssistantSearchInput): Promise<AssistantSearchResult>;
  reconcile(input: ReconcileCartInput): Promise<ReconcileCartResult>;
  quote(input: QuoteInput): Promise<QuoteResult>;
  model: ShoppingPreparationModel;
};
