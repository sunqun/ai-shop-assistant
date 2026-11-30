import "server-only";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import type { Reservation } from "@/lib/domain/commerce/models";
import type { InventoryRepository } from "@/lib/ports/repositories/commerce-repositories";
import { transactionConnection } from "@/lib/infrastructure/transaction";
import { dateString } from "./commerce-mapping";

function reservation(row: RowDataPacket): Reservation {
  return {
    cartId: String(row.cart_id),
    skuId: String(row.sku_id),
    quantity: Number(row.reserved_quantity),
    status: row.status,
    expiresAt: dateString(row.expires_at),
  };
}

export const inventoryRepository: InventoryRepository = {
  async expired(tx, limit) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      `SELECT cart_id, sku_id, reserved_quantity, status, expires_at FROM inventory_reservations WHERE status = 'ACTIVE' AND expires_at IS NOT NULL AND expires_at <= CURRENT_TIMESTAMP ORDER BY sku_id, cart_id${limit === undefined ? "" : " LIMIT ?"}`,
      limit === undefined ? [] : [limit]
    );
    return rows.map(reservation);
  },
  async cartReservations(tx, cartId) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT cart_id, sku_id, reserved_quantity, status, expires_at FROM inventory_reservations WHERE cart_id = ? AND status = 'ACTIVE' ORDER BY sku_id",
      [cartId]
    );
    return rows.map(reservation);
  },
  async lockSkus(tx, skuIds) {
    if (!skuIds.length) return [];
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT sku_id, on_hand, reserved FROM inventory_skus WHERE sku_id IN (?) ORDER BY sku_id FOR UPDATE",
      [[...new Set(skuIds)].sort()]
    );
    return rows.map((row) => ({
      skuId: String(row.sku_id),
      onHand: Number(row.on_hand),
      reserved: Number(row.reserved),
    }));
  },
  async lockReservations(tx, skuIds) {
    if (!skuIds.length) return [];
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT cart_id, sku_id, reserved_quantity, status, expires_at FROM inventory_reservations WHERE sku_id IN (?) ORDER BY sku_id, cart_id FOR UPDATE",
      [[...new Set(skuIds)].sort()]
    );
    return rows.map(reservation);
  },
  async adjust(tx, skuId, onHandDelta, reservedDelta) {
    const [result] = await transactionConnection(tx).execute<ResultSetHeader>(
      "UPDATE inventory_skus SET on_hand = CAST(on_hand AS SIGNED) + ?, reserved = CAST(reserved AS SIGNED) + ?, version = version + IF(? < 0, 1, 0) WHERE sku_id = ? AND CAST(on_hand AS SIGNED) + ? >= 0 AND CAST(reserved AS SIGNED) + ? >= 0 AND CAST(reserved AS SIGNED) + ? <= CAST(on_hand AS SIGNED) + ?",
      [
        onHandDelta,
        reservedDelta,
        onHandDelta,
        skuId,
        onHandDelta,
        reservedDelta,
        reservedDelta,
        onHandDelta,
      ]
    );
    return result.affectedRows === 1;
  },
  async setStatus(tx, cartId, skuId, status) {
    const [result] = await transactionConnection(tx).execute<ResultSetHeader>(
      "UPDATE inventory_reservations SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE cart_id = ? AND sku_id = ? AND status = 'ACTIVE'",
      [status, cartId, skuId]
    );
    return result.affectedRows === 1;
  },
  async reserve(tx, cartId, skuId, quantity, expiresAt) {
    await transactionConnection(tx).execute(
      "INSERT INTO inventory_reservations (cart_id, sku_id, reserved_quantity, status, expires_at) VALUES (?, ?, ?, 'ACTIVE', ?) ON DUPLICATE KEY UPDATE reserved_quantity = VALUES(reserved_quantity), status = 'ACTIVE', expires_at = VALUES(expires_at)",
      [cartId, skuId, quantity, new Date(expiresAt)]
    );
  },
  async event(tx, input) {
    await transactionConnection(tx).execute(
      "INSERT INTO inventory_reservation_events (event_id, cart_id, sku_id, event_type, quantity, request_key) VALUES (?, ?, ?, ?, ?, ?)",
      [input.eventId, input.cartId, input.skuId, input.type, input.quantity, input.requestKey]
    );
  },
};
