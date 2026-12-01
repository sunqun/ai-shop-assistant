import type { CommerceDependencies } from "@/lib/ports/commerce";
import type { TransactionContext } from "@/lib/ports/transaction";
import type { CartSource, OrderSnapshot } from "@/lib/domain/commerce/models";
import type { SubmitAiOrderInput, SubmitWebOrderInput } from "./types";
import { OrderServiceError } from "@/lib/domain/commerce/errors";
import { assertOrderReplay } from "@/lib/domain/commerce/cart-rules";
import {
  assertOrderCart,
  assertOrderQuote,
  selectItems,
  assertReservations,
  assertConsumable,
  priceItems,
  assertCurrentPrice,
} from "@/lib/domain/commerce/quote-rules";
import { toMinor } from "@/lib/domain/pricing/calculate-best-quote";
import { cartIdFor, promotionFacts } from "@/lib/application/commerce/transaction-helpers";
import type { FlashSaleSettlement } from "@/lib/domain/flash-sale/types";
import { assertFlashSaleItems, assertFlashSaleStock } from "@/lib/domain/flash-sale/rules";
import { AppError } from "@/lib/errors";

export async function submitOrderInTransaction<S extends CartSource>(
  deps: CommerceDependencies,
  tx: TransactionContext,
  input: SubmitAiOrderInput,
  source: S,
  settlement?: FlashSaleSettlement
): Promise<OrderSnapshot<S>> {
  if (settlement && (settlement.userid !== input.userid || source !== "AI"))
    throw new AppError("FORBIDDEN", "预约结算绑定无效。");
  const cartId = settlement?.cartId ?? cartIdFor(deps, input.userid, source, "order");
  const user = await deps.facts.lockUser(tx, input.userid);
  if (!user) throw new OrderServiceError("UNAUTHENTICATED");
  const existing = await deps.orders.find(tx, input.userid, input.idempotencyKey);
  if (existing) {
    assertOrderReplay(existing, cartId, input.cartVersion, input.quoteId);
    return (existing.response ?? {
      orderGroupId: existing.orderGroupId,
      source,
      orders: await deps.orders.orderIds(tx, existing.orderGroupId),
      audit: { provenance: source === "WEB" ? "web" : "assistant", userId: input.userid },
    }) as OrderSnapshot<S>;
  }
  const cart = await deps.carts.lock(tx, cartId);
  if (cart && cart.userid !== input.userid) throw new OrderServiceError("CART_SOURCE_MISMATCH");
  assertOrderCart(user.authorized, cart, source, input.cartVersion, deps.runtime.now());
  const quote = await deps.quotes.lock(tx, input.quoteId, cartId);
  assertOrderQuote(quote, input.cartVersion, input.idempotencyKey, deps.runtime.now());
  if (settlement && (quote.shoppingTaskId !== settlement.shoppingTaskId ||
      deps.runtime.now() < Date.parse(settlement.executeAt)))
    throw new AppError("FLASH_SALE_NOT_DUE", "预约尚未到执行时间或绑定无效。");
  const items = selectItems(await deps.carts.items(tx, cartId), quote.selectedSkuIds, true);
  assertFlashSaleItems(items, settlement);
  const stocks = await deps.inventory.lockSkus(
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
    quote.shoppingTaskId,
    input.mcpAuthorized
  );
  const now = deps.runtime.now();
  assertOrderCart(user.authorized, cart, source, input.cartVersion, now);
  assertOrderQuote(quote, input.cartVersion, input.idempotencyKey, now);
  if (settlement) assertFlashSaleStock(items, stocks);
  else {
    assertReservations(cartId, items, reservations, now, true);
    assertConsumable(items, stocks);
  }
  assertCurrentPrice(quote, priceItems(items, products, source, facts, true, settlement));
  for (const item of items) {
    if (
      !(await deps.inventory.adjust(
        tx,
        item.skuId,
        -item.allocatedQuantity,
        settlement ? 0 : -item.allocatedQuantity
      ))
    )
      throw new OrderServiceError("OUT_OF_STOCK");
    if (!settlement && !(await deps.inventory.setStatus(tx, cartId, item.skuId, "CONSUMED")))
      throw new Error("INVENTORY_RESERVATION_INVARIANT_FAILED");
    await deps.inventory.event(tx, {
      eventId: deps.runtime.id(),
      cartId,
      skuId: item.skuId,
      type: "CONSUMED",
      quantity: item.allocatedQuantity,
      requestKey: input.idempotencyKey,
    });
  }
  const response = {
    orderGroupId: deps.runtime.id(),
    source,
    orders: [{ orderId: deps.runtime.id() }],
    audit: { provenance: source === "WEB" ? "web" : "assistant", userId: input.userid },
  } as OrderSnapshot<S>;
  await deps.orders.insert(tx, {
    userid: input.userid,
    cartId,
    cartVersion: input.cartVersion,
    quoteId: input.quoteId,
    idempotencyKey: input.idempotencyKey,
    response,
    items: items.map((item) => ({
      skuId: item.skuId,
      quantity: item.allocatedQuantity,
      unitPriceMinor: toMinor(products.get(item.productId)!.price),
      productName: products.get(item.productId)!.name,
    })),
    auditId: deps.runtime.id(),
  });
  if (!(await deps.quotes.consume(tx, input.quoteId)))
    throw new OrderServiceError("QUOTE_ALREADY_USED");
  if (source === "WEB") {
    await deps.carts.removeItems(
      tx,
      cartId,
      items.map((item) => item.skuId)
    );
    await deps.carts.incrementVersion(tx, cartId);
  }
  return response;
}

export function createOrderSubmissionUseCases(deps: CommerceDependencies) {
  return {
    submitWebOrder: (input: SubmitWebOrderInput) =>
      deps.transactions.run((tx) => submitOrderInTransaction(deps, tx, input, "WEB")),
    submitAiOrder: (input: SubmitAiOrderInput) =>
      deps.transactions.run((tx) => submitOrderInTransaction(deps, tx, input, "AI")),
  };
}
