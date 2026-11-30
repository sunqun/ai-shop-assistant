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

export async function quoteCartInTransaction(
  deps: CommerceDependencies,
  tx: TransactionContext,
  input: QuoteInput
): Promise<QuoteResult> {
  const cartId = cartIdFor(deps, input.userid, input.expectedSource ?? "WEB", "quote");
  if (!(await deps.facts.lockUser(tx, input.userid)))
    throw new QuoteServiceError("UNAUTHENTICATED");
  const cart = await deps.carts.lock(tx, cartId);
  if (cart && cart.userid !== input.userid) throw new QuoteServiceError("CART_NOT_FOUND");
  assertQuoteCart(cart, input.cartVersion, input.expectedSource, deps.runtime.now());
  const items = selectItems(await deps.carts.items(tx, cartId), input.selectedSkuIds, false);
  await deps.inventory.lockSkus(
    tx,
    items.map((item) => item.skuId)
  );
  const reservations = await deps.inventory.lockReservations(
    tx,
    items.map((item) => item.skuId)
  );
  const products = await deps.facts.products(
    tx,
    items.map((item) => item.productId),
    true
  );
  const facts = await promotionFacts(
    deps,
    tx,
    input.userid,
    input.shoppingTaskId,
    input.mcpAuthorized
  );
  const now = deps.runtime.now();
  assertQuoteCart(cart, input.cartVersion, input.expectedSource, now);
  assertReservations(cartId, items, reservations, now, false);
  const price = priceItems(items, products, cart.source, facts, false);
  const expiresAt = quoteExpiry(cart.expiresAt!, now);
  const quoteId = deps.runtime.id();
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

export function createQuoteUseCases(deps: CommerceDependencies) {
  return {
    quote: (input: QuoteInput) =>
      deps.transactions.run((tx) => quoteCartInTransaction(deps, tx, input)),
  };
}
