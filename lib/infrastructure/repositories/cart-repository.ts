import "server-only";
import type { RowDataPacket } from "mysql2/promise";
import type { CartRepository } from "@/lib/ports/repositories/commerce-repositories";
import type { CartRecord, CartSource } from "@/lib/domain/commerce/models";
import type { TransactionContext } from "@/lib/ports/transaction";
import { transactionConnection } from "@/lib/infrastructure/transaction";
import { dateString, jsonValue } from "./commerce-mapping";

type CartRow = RowDataPacket & {
  cart_id: string;
  userid: string;
  source: CartSource;
  cart_version: number;
  expires_at: Date | string | null;
};
async function readCart(
  tx: TransactionContext,
  cartId: string,
  userid?: string
): Promise<CartRecord | null> {
  const [rows] = await transactionConnection(tx).query<CartRow[]>(
    "SELECT cart_id, userid, source, cart_version, expires_at FROM carts WHERE cart_id = ?" +
      (userid === undefined ? " FOR UPDATE" : " AND userid = ?"),
    userid === undefined ? [cartId] : [cartId, userid]
  );
  const row = rows[0];
  return row
    ? {
        cartId: String(row.cart_id),
        userid: String(row.userid),
        source: row.source,
        cartVersion: Number(row.cart_version),
        expiresAt: dateString(row.expires_at),
      }
    : null;
}

export const cartRepository: CartRepository = {
  async ensure(tx, cartId, userid, source) {
    await transactionConnection(tx).execute(
      "INSERT INTO carts (cart_id, userid, source, cart_version) VALUES (?, ?, ?, 0) ON DUPLICATE KEY UPDATE cart_id = cart_id",
      [cartId, userid, source]
    );
  },
  get: (tx, cartId, userid) => readCart(tx, cartId, userid),
  lock: (tx, cartId) => readCart(tx, cartId),
  async items(tx, cartId) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT ci.sku_id, s.product_id, ci.requested_quantity, ci.allocated_quantity, ci.unavailable_quantity FROM cart_items ci INNER JOIN inventory_skus s ON s.sku_id = ci.sku_id WHERE ci.cart_id = ? ORDER BY ci.sku_id",
      [cartId]
    );
    return rows.map((row) => ({
      skuId: String(row.sku_id),
      productId: String(row.product_id),
      requestedQuantity: Number(row.requested_quantity),
      allocatedQuantity: Number(row.allocated_quantity),
      unavailableQuantity: Number(row.unavailable_quantity),
    }));
  },
  async mutation(tx, cartId, key) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT payload_hash, response_json FROM cart_mutations WHERE cart_id = ? AND idempotency_key = ? FOR UPDATE",
      [cartId, key]
    );
    return rows[0]
      ? { payloadHash: String(rows[0].payload_hash), response: jsonValue(rows[0].response_json) }
      : null;
  },
  async saveMutation(tx, cartId, key, hash, response) {
    await transactionConnection(tx).execute(
      "INSERT INTO cart_mutations (cart_id, idempotency_key, payload_hash, response_json) VALUES (?, ?, ?, ?)",
      [cartId, key, hash, JSON.stringify(response)]
    );
  },
  async replaceItems(tx, cartId, items) {
    const connection = transactionConnection(tx);
    await connection.execute("DELETE FROM cart_items WHERE cart_id = ?", [cartId]);
    for (const item of items)
      await connection.execute(
        "INSERT INTO cart_items (cart_id, sku_id, requested_quantity, allocated_quantity, unavailable_quantity) VALUES (?, ?, ?, ?, ?)",
        [cartId, item.skuId, item.quantity, item.allocatedQuantity, item.unavailableQuantity]
      );
  },
  async update(tx, cartId, version, expiresAt) {
    await transactionConnection(tx).execute(
      "UPDATE carts SET cart_version = ?, expires_at = ?, updated_at = CURRENT_TIMESTAMP WHERE cart_id = ?",
      [version, new Date(expiresAt), cartId]
    );
  },
  async removeItems(tx, cartId, skuIds) {
    await transactionConnection(tx).query(
      "DELETE FROM cart_items WHERE cart_id = ? AND sku_id IN (?)",
      [cartId, skuIds]
    );
  },
  async incrementVersion(tx, cartId) {
    await transactionConnection(tx).execute(
      "UPDATE carts SET cart_version = cart_version + 1, updated_at = CURRENT_TIMESTAMP WHERE cart_id = ?",
      [cartId]
    );
  },
};
