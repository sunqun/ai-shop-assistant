import "server-only";
import type { RowDataPacket, ResultSetHeader } from "mysql2/promise";
import type { PaymentLinkRecord } from "@/lib/application/payment-links/types";
import type { PaymentLinkRepository } from "@/lib/ports/repositories/payment-link-repository";
import { transactionConnection } from "@/lib/infrastructure/transaction";
import { dateString, jsonValue } from "./commerce-mapping";

const SELECT_LINK =
  "SELECT pl.link_id, pl.token_value, pl.userid, pl.cart_token, pl.product_id, pl.quantity, pl.created_at, pl.deleted_at, u.username FROM payment_links pl INNER JOIN users u ON u.userid = pl.userid";
function mapLink(row: RowDataPacket): PaymentLinkRecord {
  return {
    linkId: String(row.link_id),
    token: String(row.token_value),
    userid: String(row.userid),
    cartToken: String(row.cart_token),
    productId: String(row.product_id),
    quantity: Number(row.quantity),
    username: String(row.username),
    createdAt: dateString(row.created_at)!,
    deletedAt: dateString(row.deleted_at),
  };
}

export const paymentLinkRepository: PaymentLinkRepository = {
  async byId(tx, linkId) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      SELECT_LINK + " WHERE pl.link_id = ? LIMIT 1",
      [linkId]
    );
    return rows[0] ? mapLink(rows[0]) : null;
  },
  async byToken(tx, tokenHash, lock = false) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      SELECT_LINK + " WHERE pl.token_hash = ? LIMIT 1" + (lock ? " FOR UPDATE" : ""),
      [tokenHash]
    );
    return rows[0] ? mapLink(rows[0]) : null;
  },
  async list(tx, userid) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      SELECT_LINK + " WHERE pl.userid = ? AND pl.deleted_at IS NULL ORDER BY pl.created_at DESC",
      [userid]
    );
    return rows.map(mapLink);
  },
  async insert(tx, input) {
    await transactionConnection(tx).execute(
      "INSERT INTO payment_links (link_id, token_value, token_hash, userid, cart_token, product_id, quantity) VALUES (?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE link_id = link_id",
      [
        input.linkId,
        input.token,
        input.tokenHash,
        input.userid,
        input.cartToken,
        input.productId,
        input.quantity,
      ]
    );
  },
  async remove(tx, userid, linkId) {
    const [result] = await transactionConnection(tx).execute<ResultSetHeader>(
      "UPDATE payment_links SET deleted_at = CURRENT_TIMESTAMP WHERE link_id = ? AND userid = ? AND deleted_at IS NULL",
      [linkId, userid]
    );
    return result.affectedRows === 1;
  },
  async receipt(tx, userid, orderKey) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT JSON_EXTRACT(response_json, '$.paymentLinkReceipt') AS receipt FROM order_groups WHERE userid = ? AND idempotency_key = ? FOR UPDATE",
      [userid, orderKey]
    );
    return rows[0]?.receipt == null ? null : jsonValue(rows[0].receipt);
  },
  async saveReceipt(tx, groupId, receipt) {
    await transactionConnection(tx).execute(
      "UPDATE order_groups SET response_json = JSON_SET(response_json, '$.paymentLinkReceipt', CAST(? AS JSON)) WHERE order_group_id = ?",
      [JSON.stringify(receipt), groupId]
    );
  },
};
