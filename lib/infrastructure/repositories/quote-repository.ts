import "server-only";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import type { QuoteRepository } from "@/lib/ports/repositories/commerce-repositories";
import { transactionConnection } from "@/lib/infrastructure/transaction";
import { dateString, jsonValue } from "./commerce-mapping";

export const quoteRepository: QuoteRepository = {
  async lock(tx, quoteId, cartId) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT quote_id, cart_id, cart_version, subtotal_minor, discount_minor, shipping_minor, total_minor, promotion, rule_version, expires_at, consumed_at, selected_sku_ids, shopping_task_id FROM cart_quotes WHERE quote_id = ? AND cart_id = ? FOR UPDATE",
      [quoteId, cartId]
    );
    const row = rows[0];
    return row
      ? {
          quoteId: String(row.quote_id),
          cartId: String(row.cart_id),
          cartVersion: Number(row.cart_version),
          subtotalMinor: Number(row.subtotal_minor),
          discountMinor: Number(row.discount_minor),
          shippingMinor: Number(row.shipping_minor),
          totalMinor: Number(row.total_minor),
          promotion: String(row.promotion),
          ruleVersion: String(row.rule_version),
          expiresAt: dateString(row.expires_at)!,
          consumedAt: dateString(row.consumed_at),
          selectedSkuIds: row.selected_sku_ids == null ? null : jsonValue(row.selected_sku_ids),
          shoppingTaskId: row.shopping_task_id ?? null,
        }
      : null;
  },
  async insert(tx, quote) {
    await transactionConnection(tx).execute(
      "INSERT INTO cart_quotes (quote_id, cart_id, cart_version, promotion, rule_version, subtotal_minor, discount_minor, shipping_minor, total_minor, expires_at, selected_sku_ids, shopping_task_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [
        quote.quoteId,
        quote.cartId,
        quote.cartVersion,
        quote.promotion,
        quote.ruleVersion,
        quote.subtotalMinor,
        quote.discountMinor,
        quote.shippingMinor,
        quote.totalMinor,
        new Date(quote.expiresAt),
        quote.selectedSkuIds == null ? null : JSON.stringify(quote.selectedSkuIds),
        quote.shoppingTaskId,
      ]
    );
  },
  async consume(tx, quoteId) {
    const [result] = await transactionConnection(tx).execute<ResultSetHeader>(
      "UPDATE cart_quotes SET consumed_at = CURRENT_TIMESTAMP(3) WHERE quote_id = ? AND consumed_at IS NULL",
      [quoteId]
    );
    return result.affectedRows === 1;
  },
};
