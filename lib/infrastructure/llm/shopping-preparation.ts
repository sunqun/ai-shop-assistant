import "server-only";
import { z } from "zod";
import { createLLMFromEnv } from "@/lib/llm";
import { runReAct } from "@/lib/llm/reAct";
import type { Message, Tool } from "@/lib/llm/type";
import type { ShoppingFinal } from "@/lib/domain/shopping-tasks/preparation";
import type { PreparationActions, ShoppingPreparationModel } from "@/lib/ports/shopping-preparation";
function createTools(actions: PreparationActions): Record<string, Tool> { return {
    search_products: {
      description:
        "Read the real catalog results for the original user request. Original constraints are preserved even if query is rewritten.",
      retryOnExecutionError: true,
      inputSchema: z.object({ query: z.string().trim().min(1).max(1000) }).strict(),
      execute: actions.search_products,
    },
    select_recommended_product: {
      description:
        "Select the first in-stock product from the latest catalog search results, preserving the order returned by the catalog.",
      inputSchema: z.object({}).strict(),
      execute: actions.select_recommended_product,
    },
    add_selected_to_cart: {
      description: "Add the selected product using the server-verified requested quantity.",
      inputSchema: z.object({ quantity: z.number().int().min(1).max(99) }).strict(),
      execute: actions.add_selected_to_cart,
    },
    quote_cart: {
      description: "Revalidate stock and calculate the current total before ordering.",
      inputSchema: z.object({}).strict(),
      execute: actions.quote_cart,
    },
    final_answer: {
      description: "Finish with a concise user-facing result after the workflow is complete.",
      inputSchema: z
        .object({
          status: z.enum(["ready_for_confirmation", "failed"]),
          message: z.string().trim().min(1).max(1000),
        })
        .strict(),
      execute: actions.final_answer,
    },
  }; }
export const shoppingPreparationModel: ShoppingPreparationModel = {
  async run(input, actions) {
    const { requestedQuantity } = input;
const llm = createLLMFromEnv();
  // This endpoint is a single HTTP response rather than a streamed UI session,
  // so expose retry progress in server logs while the shared client retries safely.
  llm.addEventListener("retry", (event) => {
    const { attempt, maxAttempts, lastError } = (
      event as CustomEvent<{
        attempt: number;
        maxAttempts: number;
        lastError: unknown;
      }>
    ).detail;
    const errorType =
      lastError && typeof lastError === "object" && "type" in lastError
        ? String(lastError.type)
        : "unknown";
    console.warn("shopping assistant model retry", {
      attempt,
      maxAttempts,
      errorType,
    });
  });

  const tools = createTools(actions);
  const messages: Message[] = [
    {
      role: "system",
      content: [
        "You are a shopping ReAct agent.",
        "Catalog alternatives may have disclosed differences from the request. Still prepare the selected catalog product and its real quote; the server will show those differences and obtain acceptance before any order submission. Never replace the selected product or treat a difference as already accepted.",
        `Use tools to search the real catalog, select the first in-stock product in catalog order, add exactly ${requestedQuantity} units, quote the cart, and finish with the real quote. Never submit orders; only the server task state machine may commit.`,
        "Never invent product, price, stock, quote, or order data. End by calling final_answer.",
      ].join("\n"),
    },
    { role: "user", content: input.query },
  ];

  // LLM.client is the retry-aware facade, so every ReAct model step gets the
  // same transport retry handling as the one-shot intent parser.
  const result = await runReAct<ShoppingFinal>(llm.client, messages, tools, "final_answer", {
    maxSteps: 8,
    abortSignal: input.signal,
  });
  return result.result;

  },
};
