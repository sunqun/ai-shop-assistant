import type { CommerceDependencies } from "@/lib/ports/commerce";
import type { TransactionContext } from "@/lib/ports/transaction";
import type { ReconcileCartInput, ReconcileCartResult, CartSource, UserCartView } from "./types";
import { normalizeCartLines, allocateCartLines } from "@/lib/domain/inventory/allocation";
import { CartServiceError } from "@/lib/domain/commerce/errors";
import { assertCartOwner, cartExpiry } from "@/lib/domain/commerce/cart-rules";
import { reservationReleaseStatus } from "@/lib/domain/inventory/reservations";
import { cartIdFor } from "@/lib/application/commerce/transaction-helpers";
import { FLASH_SALE_PRODUCT_ID, assertFlashSaleItems, FlashSaleError } from "@/lib/domain/flash-sale/rules";

export async function reconcileCartInTransaction(
  deps: CommerceDependencies,
  tx: TransactionContext,
  input: ReconcileCartInput
): Promise<ReconcileCartResult> {
  const cartId = cartIdFor(deps, input.userid, input.source, "cart");
  let lines: ReturnType<typeof normalizeCartLines>;
  try {
    lines = normalizeCartLines(
      input.items.map((item) => ({
        skuId: item && typeof item === "object" ? item.id : undefined,
        quantity: item && typeof item === "object" ? item.quantity : undefined,
      }))
    );
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_CART_ITEMS")
      throw new CartServiceError("INVALID_CART_ITEMS");
    throw error;
  }
  const payloadHash = deps.runtime.hash(JSON.stringify({ source: input.source, lines }));
  if (lines.some((line) => line.skuId === FLASH_SALE_PRODUCT_ID))
    throw new FlashSaleError("FLASH_SALE_RESERVATION_REQUIRED", "福袋调试期间仅支持在 AI 助手中预约抢购。");
  // Serialize WEB/AI mutations for the user before locking cart, sorted SKUs and reservations.
  if (!(await deps.facts.lockUser(tx, input.userid))) throw new CartServiceError("UNAUTHENTICATED");
  await deps.carts.ensure(tx, cartId, input.userid, input.source);
  const cart = await deps.carts.lock(tx, cartId);
  assertCartOwner(cart, input.userid, input.source);
  const existing = await deps.carts.mutation(tx, cartId, input.idempotencyKey);
  if (existing) {
    if (existing.payloadHash !== payloadHash) throw new CartServiceError("IDEMPOTENCY_KEY_REUSED");
    return existing.response;
  }
  const expired = await deps.inventory.expired(tx);
  const previous = await deps.inventory.cartReservations(tx, cartId);
  const skuIds = [
    ...new Set([
      ...lines.map((line) => line.skuId),
      ...expired.map((row) => row.skuId),
      ...previous.map((row) => row.skuId),
    ]),
  ].sort();
  const stocks = await deps.inventory.lockSkus(tx, skuIds);
  const balances = new Map(
    stocks.map((stock) => [stock.skuId, { onHand: stock.onHand, reserved: stock.reserved }])
  );
  const reservations = await deps.inventory.lockReservations(tx, skuIds);
  const now = deps.runtime.now();
  for (const reservation of reservations) {
    const status = reservationReleaseStatus(reservation, cartId, now);
    if (!status) continue;
    if (
      !(await deps.inventory.adjust(tx, reservation.skuId, 0, -reservation.quantity)) ||
      !(await deps.inventory.setStatus(tx, reservation.cartId, reservation.skuId, status))
    )
      throw new Error("INVENTORY_RESERVATION_INVARIANT_FAILED");
    balances.get(reservation.skuId)!.reserved -= reservation.quantity;
    await deps.inventory.event(tx, {
      eventId: deps.runtime.id(),
      cartId: reservation.cartId,
      skuId: reservation.skuId,
      type: status,
      quantity: reservation.quantity,
      requestKey: input.idempotencyKey,
    });
  }
  const allocations = allocateCartLines(lines, balances);
  const expiresAt = cartExpiry(now);
  const cartVersion = cart.cartVersion + 1;
  await deps.carts.replaceItems(tx, cartId, allocations);
  // Resolve actual SKU-to-product bindings as well, so an alternate SKU cannot bypass the activity rule.
  assertFlashSaleItems(await deps.carts.items(tx, cartId));
  for (const item of allocations) {
    if (item.allocatedQuantity === 0) continue;
    if (!(await deps.inventory.adjust(tx, item.skuId, 0, item.allocatedQuantity)))
      throw new Error("INVENTORY_RESERVATION_INVARIANT_FAILED");
    await deps.inventory.reserve(tx, cartId, item.skuId, item.allocatedQuantity, expiresAt);
    await deps.inventory.event(tx, {
      eventId: deps.runtime.id(),
      cartId,
      skuId: item.skuId,
      type: "RESERVED",
      quantity: item.allocatedQuantity,
      requestKey: input.idempotencyKey,
    });
  }
  await deps.carts.update(tx, cartId, cartVersion, expiresAt);
  const result: ReconcileCartResult = {
    cartId,
    source: input.source,
    cartVersion,
    expiresAt,
    split: allocations.some((item) => item.unavailableQuantity > 0),
    fullyOutOfStock:
      allocations.length > 0 && allocations.every((item) => item.allocatedQuantity === 0),
    allocations,
    quote: { status: "needs_requote", code: "QUOTE_REQUIRED" },
  };
  await deps.carts.saveMutation(tx, cartId, input.idempotencyKey, payloadHash, result);
  return result;
}

export function createCartUseCases(deps: CommerceDependencies) {
  return {
    reconcile: (input: ReconcileCartInput) =>
      deps.transactions.run((tx) => reconcileCartInTransaction(deps, tx, input)),
    getUserCart: (userid: string, source: CartSource): Promise<UserCartView> =>
      deps.transactions.read(async (tx) => {
        const cartId = cartIdFor(deps, userid, source, "cart");
        const cart = await deps.carts.get(tx, cartId, userid);
        return {
          cartId,
          source: cart?.source ?? source,
          cartVersion: cart?.cartVersion ?? 0,
          expiresAt: cart?.expiresAt ?? null,
          items: cart ? await deps.carts.items(tx, cartId) : [],
        };
      }),
  };
}
