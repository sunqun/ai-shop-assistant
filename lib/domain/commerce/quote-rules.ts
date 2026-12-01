import { calculateBestQuote, lineSubtotalMinor } from "@/lib/domain/pricing/calculate-best-quote";
import {
  promotionAAvailable,
  promotionCEligible,
} from "@/lib/domain/promotion/promotion-eligibility";
import { OrderServiceError, QuoteServiceError } from "./errors";
import type { FlashSaleSettlement } from "@/lib/domain/flash-sale/types";
import type {
  CartRecord,
  CartItem,
  CartSource,
  CommerceProduct,
  PromotionFacts,
  QuoteRecord,
  Reservation,
  StockRecord,
} from "./models";

export function validUntil(value: string | null, now: number) {
  return value !== null && Number.isFinite(Date.parse(value)) && Date.parse(value) > now;
}

export function assertQuoteCart(
  cart: CartRecord | null,
  version: number,
  source: CartSource | undefined,
  now: number
): asserts cart is CartRecord {
  if (!cart) throw new QuoteServiceError("CART_NOT_FOUND");
  if (source && cart.source !== source) throw new QuoteServiceError("CART_SOURCE_MISMATCH");
  if (cart.cartVersion !== version) throw new QuoteServiceError("CART_CHANGED");
  if (!validUntil(cart.expiresAt, now)) throw new QuoteServiceError("CART_RESERVATION_EXPIRED");
}

export function selectItems(items: CartItem[], selected: unknown, ordering: boolean): CartItem[] {
  const fail = () => {
    throw ordering
      ? new OrderServiceError("QUOTE_EXPIRED")
      : new QuoteServiceError("INVALID_CART_SELECTION");
  };
  const available = items.filter((item) => item.allocatedQuantity > 0);
  if (
    selected != null &&
    (!Array.isArray(selected) ||
      !selected.length ||
      selected.some((sku) => typeof sku !== "string") ||
      new Set(selected).size !== selected.length)
  )
    fail();
  const selection = selected == null ? null : new Set(selected as string[]);
  const chosen = selection ? available.filter((item) => selection.has(item.skuId)) : available;
  if (selection && chosen.length !== selection.size) fail();
  if (!chosen.length)
    throw ordering ? new OrderServiceError("OUT_OF_STOCK") : new QuoteServiceError("OUT_OF_STOCK");
  return chosen;
}

export function assertReservations(
  cartId: string,
  items: CartItem[],
  reservations: Reservation[],
  now: number,
  ordering: boolean
) {
  for (const item of items) {
    const reservation = reservations.find(
      (value) => value.cartId === cartId && value.skuId === item.skuId
    );
    if (
      !reservation ||
      reservation.status !== "ACTIVE" ||
      reservation.quantity !== item.allocatedQuantity ||
      !validUntil(reservation.expiresAt, now)
    ) {
      throw ordering
        ? new OrderServiceError("CART_RESERVATION_EXPIRED")
        : new QuoteServiceError("CART_RESERVATION_EXPIRED");
    }
  }
}

export function priceItems(
  items: CartItem[],
  products: ReadonlyMap<string, CommerceProduct>,
  source: CartSource,
  facts: PromotionFacts,
  ordering: boolean,
  settlement?: FlashSaleSettlement
) {
  let subtotalMinor = 0;
  for (const item of items) {
    const product = products.get(item.productId);
    if (!product)
      throw ordering
        ? new OrderServiceError("PRICING_CATALOG_UNAVAILABLE")
        : new QuoteServiceError("PRICING_CATALOG_UNAVAILABLE");
    subtotalMinor += lineSubtotalMinor(product.price, item.allocatedQuantity);
  }
  const price = calculateBestQuote({
    subtotalMinor,
    source,
    aiSubtotalMinor: source === "AI" ? subtotalMinor : 0,
    promotionAAvailable: promotionAAvailable(facts),
    aiOrderEligible: promotionCEligible(facts),
  });
  return {
    subtotalMinor, ...price,
    ruleVersion: settlement ? `${price.ruleVersion}:sale-submit-v1` : price.ruleVersion,
  };
}

export function assertOrderCart(
  authorized: boolean,
  cart: CartRecord | null,
  source: CartSource,
  version: number,
  now: number
): asserts cart is CartRecord {
  if (!authorized) throw new OrderServiceError("AUTHORIZATION_REQUIRED");
  if (!cart || cart.source !== source) throw new OrderServiceError("CART_SOURCE_MISMATCH");
  if (cart.cartVersion !== version) throw new OrderServiceError("CART_CHANGED");
  if (!validUntil(cart.expiresAt, now)) throw new OrderServiceError("CART_RESERVATION_EXPIRED");
}

export function assertOrderQuote(
  quote: QuoteRecord | null,
  version: number,
  requestKey: string,
  now: number
): asserts quote is QuoteRecord {
  if (!quote || quote.cartVersion !== version || !validUntil(quote.expiresAt, now))
    throw new OrderServiceError("QUOTE_EXPIRED");
  if (quote.consumedAt) throw new OrderServiceError("QUOTE_ALREADY_USED");
  if (quote.shoppingTaskId && requestKey !== "shopping:" + quote.shoppingTaskId + ":order")
    throw new OrderServiceError("QUOTE_EXPIRED");
}

export function assertCurrentPrice(quote: QuoteRecord, price: ReturnType<typeof priceItems>) {
  if (
    quote.subtotalMinor !== price.subtotalMinor ||
    quote.ruleVersion !== price.ruleVersion ||
    quote.promotion !== price.selected.id ||
    quote.discountMinor !== price.selected.discountMinor ||
    quote.shippingMinor !== price.selected.shippingMinor ||
    quote.totalMinor !== price.selected.totalMinor
  )
    throw new OrderServiceError("QUOTE_EXPIRED");
}

export function assertConsumable(items: CartItem[], stocks: StockRecord[]) {
  for (const item of items) {
    const stock = stocks.find((value) => value.skuId === item.skuId);
    if (!stock || stock.onHand < item.allocatedQuantity || stock.reserved < item.allocatedQuantity)
      throw new OrderServiceError("OUT_OF_STOCK");
  }
}

export function quoteExpiry(cartExpiresAt: string, now: number) {
  return new Date(Math.min(now + 15 * 60 * 1000, Date.parse(cartExpiresAt))).toISOString();
}
