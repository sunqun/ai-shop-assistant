import type { CommerceDependencies } from "@/lib/ports/commerce";
import type { TransactionContext } from "@/lib/ports/transaction";
import type { QuoteInput, QuoteResult } from "./types";
import { QuoteServiceError } from "@/lib/domain/commerce/errors";
import {
  assertQuoteCart,
  selectItems,
  assertReservations,
  priceItems,
  quoteExpiry,
} from "@/lib/domain/commerce/quote-rules";
import { cartIdFor, promotionFacts } from "@/lib/application/commerce/transaction-helpers";

// 报价事务：在一个数据库事务内完成「校验购物车 → 选品 → 锁库存/预留 → 计价 → 落报价单」，
// 是价格计算的应用层入口。计价规则本身不在这里，统一走 domain 层的 priceItems / calculateBestQuote。
export async function quoteCartInTransaction(
  deps: CommerceDependencies,
  tx: TransactionContext,
  input: QuoteInput
): Promise<QuoteResult> {
  // 按用户 + 来源推导购物车 ID；来源缺省视为 WEB。
  const cartId = cartIdFor(deps, input.userid, input.expectedSource ?? "WEB", "quote");
  // 先锁用户行，未授权（用户不存在/未登录）直接拒绝。
  if (!(await deps.facts.lockUser(tx, input.userid)))
    throw new QuoteServiceError("UNAUTHENTICATED");
  // 锁购物车行，防止并发修改；购物车归属用户不一致视为不存在。
  const cart = await deps.carts.lock(tx, cartId);
  if (cart && cart.userid !== input.userid) throw new QuoteServiceError("CART_NOT_FOUND");
  // 第一次校验：版本、来源、有效期必须匹配，防止拿到过期/被改动的购物车。
  assertQuoteCart(cart, input.cartVersion, input.expectedSource, deps.runtime.now());
  // 选品：有 allocatedQuantity 的行，按 selectedSkuIds 过滤；报价场景传 false 表示非下单。
  const items = selectItems(await deps.carts.items(tx, cartId), input.selectedSkuIds, false);
  // 锁定涉及的 SKU，避免库存并发变更。
  await deps.inventory.lockSkus(
    tx,
    items.map((item) => item.skuId)
  );
  // 读取这些 SKU 的预留记录，后续校验预留是否仍有效。
  const reservations = await deps.inventory.lockReservations(
    tx,
    items.map((item) => item.skuId)
  );
  // 加载商品价格等信息（true 表示需要可用状态），供计价使用。
  const products = await deps.facts.products(
    tx,
    items.map((item) => item.productId),
    true
  );
  // 聚合优惠事实：已消费的优惠、任务归属、MCP 授权，决定 A/C 优惠资格。
  const facts = await promotionFacts(
    deps,
    tx,
    input.userid,
    input.shoppingTaskId,
    input.mcpAuthorized
  );
  // 锁定后取一次时间，二次校验购物车与预留仍有效（防止锁定过程中被改动或过期）。
  const now = deps.runtime.now();
  assertQuoteCart(cart, input.cartVersion, input.expectedSource, now);
  assertReservations(cartId, items, reservations, now, false);
  // 计价：汇总小计并计算最优优惠（A 满减 / B 免运费 / C AI 折扣）。
  const price = priceItems(items, products, cart.source, facts, false);
  // 报价有效期：15 分钟与购物车到期时间取较小值。
  const expiresAt = quoteExpiry(cart.expiresAt!, now);
  const quoteId = deps.runtime.id();
  // 落报价单，金额全部以最小货币单位（分）存储，并记录规则版本与选中的 SKU。
  await deps.quotes.insert(tx, {
    quoteId,
    cartId,
    cartVersion: input.cartVersion,
    subtotalMinor: price.subtotalMinor,
    discountMinor: price.selected.discountMinor,
    shippingMinor: price.selected.shippingMinor,
    totalMinor: price.selected.totalMinor,
    promotion: price.selected.id,
    ruleVersion: price.ruleVersion,
    expiresAt,
    consumedAt: null,
    selectedSkuIds: input.selectedSkuIds === undefined ? null : items.map((item) => item.skuId),
    shoppingTaskId: input.shoppingTaskId ?? null,
  });
  // 返回面向业务层的报价结果：金额字段命名收敛为 totalDueMinor，并附带命中的规则文案。
  return {
    quote: {
      quoteId,
      cartId,
      cartVersion: input.cartVersion,
      currency: "TWD",
      subtotalMinor: price.subtotalMinor,
      discountMinor: price.selected.discountMinor,
      shippingMinor: price.selected.shippingMinor,
      totalDueMinor: price.selected.totalMinor,
      promotion: price.selected.id,
      label: price.selected.label,
      ruleVersion: price.ruleVersion,
      expiresAt,
    },
    appliedRules: price.appliedRules,
  };
}

// 报价用例工厂：把「事务执行器」注入进来，对外只暴露一个 quote 入口。
export function createQuoteUseCases(deps: CommerceDependencies) {
  return {
    quote: (input: QuoteInput) =>
      deps.transactions.run((tx) => quoteCartInTransaction(deps, tx, input)),
  };
}
