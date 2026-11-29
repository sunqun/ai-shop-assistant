import { CartServiceError, OrderServiceError } from "./errors";
import type { CartRecord, CartSource, OrderHistoryRecord, OrderRecord } from "./models";

export function assertCartOwner(
  cart: CartRecord | null,
  userid: string,
  source: CartSource
): asserts cart is CartRecord {
  if (!cart || cart.userid !== userid) throw new CartServiceError("CART_OWNER_MISMATCH");
  if (cart.source !== source) throw new CartServiceError("CART_SOURCE_MISMATCH");
}

export function assertOrderReplay(
  order: OrderRecord,
  cartId: string,
  version: number,
  quoteId: string
) {
  if (order.cartId !== cartId || order.cartVersion !== version || order.quoteId !== quoteId)
    throw new OrderServiceError("IDEMPOTENCY_KEY_REUSED");
}

export function cartExpiry(now: number) {
  return new Date(now + 24 * 60 * 60 * 1000).toISOString();
}

export function orderView(record: OrderHistoryRecord) {
  const shoppingTaskId =
    record.source === "AI" &&
    record.quoteTaskId &&
    record.taskOwnerId === record.userid &&
    record.idempotencyKey === "shopping:" + record.quoteTaskId + ":order"
      ? record.quoteTaskId
      : null;
  return {
    orderGroupId: record.orderGroupId,
    source: record.source,
    shoppingTaskId,
    aiOrder: record.promotion.includes("C"),
    createdAt: record.createdAt,
    subtotalMinor: record.subtotalMinor,
    discountMinor: record.discountMinor,
    shippingMinor: record.shippingMinor,
    totalMinor: record.totalMinor,
    items: record.items.map((item) => ({
      ...item,
      productName: item.productName ?? "[历史商品名称未记录] " + item.skuId,
    })),
  };
}
