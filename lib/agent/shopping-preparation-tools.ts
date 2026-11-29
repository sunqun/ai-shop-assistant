import { z } from "zod";
import type { Tool } from "@/lib/llm/type";
import { invokeAgentTool } from "@/lib/agent/tool-registry";
import { selectTopInStockProduct } from "@/lib/domain/shopping-tasks/select-product";
import type { ProductAgentResult } from "@/lib/agent/search-products-agent";
import type {
  ShoppingFinal,
  ShoppingPreparationControl,
  ShoppingPreparationState,
} from "@/lib/agent/shopping-preparation-types";

type SuccessfulSearch = Extract<ProductAgentResult, { ok: true }>;

export function createShoppingPreparationTools(input: {
  userid: string;
  control: ShoppingPreparationControl;
  searchResult: SuccessfulSearch;
  state: ShoppingPreparationState;
}): Record<string, Tool> {
  const { userid, control, searchResult, state } = input;
  return {
    search_products: {
      description:
        "Read the real catalog results for the original user request. Original constraints are preserved even if query is rewritten.",
      retryOnExecutionError: true,
      inputSchema: z.object({ query: z.string().trim().min(1).max(1000) }).strict(),
      execute: async () => {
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
    },
    select_recommended_product: {
      description:
        "Select the first in-stock product from the latest catalog search results, preserving the order returned by the catalog.",
      inputSchema: z.object({}).strict(),
      execute: async () => {
        await control.beforeTool("selecting");
        if (state.cartVersion) return { product: state.selected };
        state.selected = selectTopInStockProduct(state.candidates);
        if (!state.selected) throw new Error("No in-stock product matched the request");
        await control.onProgress({ product: state.selected });
        return { product: state.selected };
      },
    },
    add_selected_to_cart: {
      description: "Add the selected product using the server-verified requested quantity.",
      inputSchema: z.object({ quantity: z.number().int().min(1).max(99) }).strict(),
      execute: async () => {
        await control.beforeTool("reconciling");
        if (state.cartVersion) return state.cartResult;
        if (!state.selected) throw new Error("Select a product before adding to cart");
        const result = await invokeAgentTool(
          "reconcile_cart",
          {
            items: [{ id: state.selected.id, quantity: state.requestedQuantity }],
            idempotencyKey: control.cartIdempotencyKey,
          },
          { userid }
        );
        if (!result.ok) throw new Error(result.error.message);
        if (result.data.allocations?.some((item) => item.allocatedQuantity < item.quantity)) {
          const clarification = `所选商品无法提供请求的${state.requestedQuantity}件，请调整数量或选择其他商品后继续。`;
          await control.onProgress({ error: clarification });
          throw new Error(clarification);
        }
        state.cartVersion = result.data.cartVersion;
        state.cartResult = result.data;
        return result.data;
      },
    },
    quote_cart: {
      description: "Revalidate stock and calculate the current total before ordering.",
      inputSchema: z.object({}).strict(),
      execute: async () => {
        await control.beforeTool("quoting");
        if (state.quote) return state.quote;
        if (!state.cartVersion) throw new Error("Add a product to the cart before quoting");
        const result = await invokeAgentTool(
          "quote_cart",
          { cartVersion: state.cartVersion },
          { userid, shoppingTaskId: control.shoppingTaskId }
        );
        if (!result.ok) throw new Error(result.error.message);
        state.quote = result.data;
        await control.onProgress({ quote: state.quote });
        return result.data;
      },
    },
    final_answer: {
      description: "Finish with a concise user-facing result after the workflow is complete.",
      inputSchema: z
        .object({
          status: z.enum(["ready_for_confirmation", "failed"]),
          message: z.string().trim().min(1).max(1000),
        })
        .strict(),
      execute: async (result: ShoppingFinal) => {
        await control.beforeTool();
        return {
          ...result,
          status: state.quote ? "ready_for_confirmation" : "failed",
          product: state.selected,
          quantity: state.requestedQuantity,
          quote: state.quote,
        };
      },
    },
  };
}
