/**
 * AI 购物 ReAct 执行器。
 *
 * 负责让大模型通过 ReAct 循环调用工具，完成"搜索商品 → 选品 → 加入 AI 购物车 → 报价"的准备流程。
 * 实际下单由服务端任务屏障（shopping-task-service 的 commitOrder）控制，模型不能自行下单。
 *
 */
import { createLLMFromEnv } from "@/lib/llm";
import { runReAct } from "@/lib/llm/reAct";
import type { Message } from "@/lib/llm/type";
import { searchProductsForAgent } from "@/lib/agent/search-products-agent";
import type { DialogueSnapshot } from "../intent/type";
import { selectTopInStockProduct } from "@/lib/domain/shopping-tasks/select-product";
import { createShoppingPreparationTools } from "@/lib/agent/shopping-preparation-tools";
import type {
  ShoppingFinal,
  ShoppingPreparationControl,
} from "@/lib/agent/shopping-preparation-types";

export type { ShoppingFinal, ShoppingPreparationControl } from "@/lib/agent/shopping-preparation-types";

export { selectTopInStockProduct } from "@/lib/domain/shopping-tasks/select-product";

export async function runShoppingReAct(input: {
  query: string;
  userid: string;
  dialogue?: DialogueSnapshot;
  control: ShoppingPreparationControl;
}): Promise<ShoppingFinal> {
  const control = input.control;
  // 先按用户原话检索；后续模型改写 query 不能丢掉容量、预算或排除条件。
  await control.beforeTool("searching");
  // 搜索商品：返回预检索得到的有货候选，模型不得凭 query 自行虚构商品。
  const searchResult = await searchProductsForAgent(
    input.query,
    100,
    undefined,
    undefined,
    input.dialogue?.routing
      ? {
          intent: input.dialogue.intent,
          routing: input.dialogue.routing,
        }
      : undefined,
    true
  );
  if (!searchResult.ok) throw new Error(searchResult.message);
  if (
    searchResult.intent.unresolvedConditions?.length ||
    (!searchResult.data.products.length && searchResult.data.clarification)
  )
    return {
      status: "needs_clarification",
      message:
        searchResult.data.clarification || searchResult.intent.unresolvedConditions!.join("；"),
    };
  const requestedQuantity = searchResult.intent.quantity ?? 1;
  if (!Number.isSafeInteger(requestedQuantity) || requestedQuantity < 1 || requestedQuantity > 99)
    return {
      status: "needs_clarification",
      message: "请确认明确的购买数量（1–99件）。",
    };
  // 从预检索结果中筛选出有货商品。
  const candidates = searchResult.data.products.filter((product) => product.stock > 0);
  const candidate = selectTopInStockProduct(candidates);
  await control.onProgress({
    differences: searchResult.data.differences ?? [],
    product: candidate,
    quantity: requestedQuantity,
    dialogue: {
      intent: searchResult.intent,
      routing: searchResult.routing,
      unresolvedRequired: searchResult.data.clarificationContext?.unresolvedRequired ?? [],
      unresolvedPreferences: searchResult.data.clarificationContext?.unresolvedPreferences ?? [],
      pendingSlot: undefined,
    },
  });
  // 无有货候选商品则直接失败。
  if (!candidate)
    return {
      status: "failed",
      message: "没有找到符合当前明确条件的有货商品，请调整需求后重试。",
    };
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

  const state = { candidates, requestedQuantity };
  const tools = createShoppingPreparationTools({
    userid: input.userid,
    control,
    searchResult,
    state,
  });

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
    abortSignal: control.signal,
  });
  return result.result;
}
