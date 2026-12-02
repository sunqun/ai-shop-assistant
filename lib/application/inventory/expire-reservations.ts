import type { CommerceDependencies } from "@/lib/ports/commerce";
import { reservationReleaseStatus } from "@/lib/domain/inventory/reservations";

export function createInventoryExpiryUseCase(
  deps: Pick<CommerceDependencies, "transactions" | "inventory" | "runtime">
) {
  return async function expireReservations() {
    let releasedCount = 0;
    for (;;) {
      const batch = await deps.transactions.run(async (tx) => {
        const candidates = await deps.inventory.expired(tx, 500);
        const skuIds = [...new Set(candidates.map((item) => item.skuId))].sort();
        // Match the commerce lock order: sorted SKUs, then their reservations.
        await deps.inventory.lockSkus(tx, skuIds);
        const reservations = await deps.inventory.lockReservations(tx, skuIds);
        const selected = new Set(
          candidates.map((item) => JSON.stringify([item.cartId, item.skuId]))
        );
        const now = deps.runtime.now();
        let released = 0;
        for (const reservation of reservations) {
          if (
            !selected.has(JSON.stringify([reservation.cartId, reservation.skuId])) ||
            reservationReleaseStatus(reservation, "", now) !== "EXPIRED"
          )
            continue;
          if (
            !(await deps.inventory.adjust(tx, reservation.skuId, 0, -reservation.quantity)) ||
            !(await deps.inventory.setStatus(tx, reservation.cartId, reservation.skuId, "EXPIRED"))
          )
            throw new Error("INVENTORY_RESERVATION_INVARIANT_FAILED");
          await deps.inventory.event(tx, {
            eventId: deps.runtime.id(),
            cartId: reservation.cartId,
            skuId: reservation.skuId,
            type: "EXPIRED",
            quantity: reservation.quantity,
            requestKey: null,
          });
          released += 1;
        }
        return { count: candidates.length, released };
      });
      releasedCount += batch.released;
      if (batch.count < 500) break;
    }
    return { releasedCount, processedAt: new Date(deps.runtime.now()).toISOString() };
  };
}
