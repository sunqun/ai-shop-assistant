import { selectTopInStockProduct } from "@/lib/domain/shopping-tasks/select-product";
import type { AssistantSearchResult } from "@/lib/ports/assistant-search";
import type { ShoppingFinal, ShoppingPreparationControl, ShoppingPreparationState } from "@/lib/domain/shopping-tasks/preparation";
import type { ShoppingPreparationDependencies, PreparationActions } from "@/lib/ports/shopping-preparation";
export function createShoppingPreparationActions(input: { userid: string; control: ShoppingPreparationControl; searchResult: Extract<AssistantSearchResult, {ok:true}>; state: ShoppingPreparationState }, dependencies: ShoppingPreparationDependencies): PreparationActions {
  const { userid, control, searchResult, state } = input;
  return {
search_products: async () => {
        await control.beforeTool("searching");
        if (state.cartVersion)
          throw new Error("The cart is already prepared; finish with the current quote");
        return {
          products: state.candidates,
          differences: searchResult.data.differences ?? [],
          nextCursor: searchResult.data.nextCursor,
          intentSummary: searchResult.intent,
        };
      },
select_recommended_product: async () => {
        await control.beforeTool("selecting");
        if (state.cartVersion) return { product: state.selected };
        state.selected = selectTopInStockProduct(state.candidates);
        if (!state.selected) throw new Error("No in-stock product matched the request");
        await control.onProgress({ product: state.selected });
        return { product: state.selected };
      },
add_selected_to_cart: async () => {
        await control.beforeTool("reconciling");
        if (state.cartVersion) return state.cartResult;
        if (!state.selected) throw new Error("Select a product before adding to cart");
        const result = await dependencies.reconcile({ userid, source: "AI", items: [{ id: state.selected.id, quantity: state.requestedQuantity }], idempotencyKey: control.cartIdempotencyKey });
        if (result.allocations?.some((item) => item.allocatedQuantity < item.quantity)) {
          const clarification = `所选商品无法提供请求的${state.requestedQuantity}件，请调整数量或选择其他商品后继续。`;
          await control.onProgress({ error: clarification });
          throw new Error(clarification);
        }
        state.cartVersion = result.cartVersion;
        state.cartResult = result;
        return result;
      },
quote_cart: async () => {
        await control.beforeTool("quoting");
        if (state.quote) return state.quote;
        if (!state.cartVersion) throw new Error("Add a product to the cart before quoting");
        const result = await dependencies.quote({ userid, expectedSource: "AI", cartVersion: state.cartVersion, shoppingTaskId: control.shoppingTaskId });
        state.quote = result;
        await control.onProgress({ quote: state.quote });
        return result;
      },
final_answer: async (result: ShoppingFinal) => {
        await control.beforeTool();
        return {
          ...result,
          status: state.quote ? "ready_for_confirmation" : "failed",
          product: state.selected,
          quantity: state.requestedQuantity,
          quote: state.quote,
        };
      }
};
}
