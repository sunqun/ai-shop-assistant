import type { ShoppingTaskPreparationInput } from "@/lib/ports/shopping-task-operations";
import type { ShoppingPreparationDependencies } from "@/lib/ports/shopping-preparation";
import type { ShoppingFinal } from "@/lib/domain/shopping-tasks/preparation";
import { selectTopInStockProduct } from "@/lib/domain/shopping-tasks/select-product";
import { createShoppingPreparationActions } from "./preparation-actions";
export function createShoppingPreparation(dependencies: ShoppingPreparationDependencies) {
  return async (input: ShoppingTaskPreparationInput): Promise<ShoppingFinal> => {
  const control = input.control;
  // 先按用户原话检索；后续模型改写 query 不能丢掉容量、预算或排除条件。
  await control.beforeTool("searching");
  // 搜索商品：返回预检索得到的有货候选，模型不得凭 query 自行虚构商品。
  const searchResult = await dependencies.search({ query: input.query, pageSize: 100,
    prepared: input.dialogue?.routing ? { intent: input.dialogue.intent, routing: input.dialogue.routing } : undefined,
    includeAlternatives: true });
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
  const actions = createShoppingPreparationActions({ userid: input.userid, control, searchResult, state: { candidates, requestedQuantity } }, dependencies);
  return dependencies.model.run({ query: input.query, requestedQuantity, signal: control.signal }, actions);
  };
}
