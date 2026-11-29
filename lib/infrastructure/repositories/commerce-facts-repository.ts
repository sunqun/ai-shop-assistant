import "server-only";
import type { RowDataPacket } from "mysql2/promise";
import type { CommerceFactsRepository } from "@/lib/ports/repositories/commerce-repositories";
import { transactionConnection } from "@/lib/infrastructure/transaction";

export const commerceFactsRepository: CommerceFactsRepository = {
  async lockUser(tx, userid) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT userid, is_authorized FROM users WHERE userid = ? FOR UPDATE",
      [userid]
    );
    return rows[0] ? { authorized: Boolean(rows[0].is_authorized) } : null;
  },
  async consumedPromotions(tx, userid) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT DISTINCT q.promotion FROM order_groups og INNER JOIN cart_quotes q ON q.quote_id = og.quote_id WHERE og.userid = ? AND q.consumed_at IS NOT NULL",
      [userid]
    );
    return rows.map((row) => String(row.promotion));
  },
  async ownsTask(tx, userid, taskId) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT task_id FROM shopping_tasks WHERE task_id = ? AND userid = ?",
      [taskId, userid]
    );
    return rows.length === 1;
  },
  async products(tx, productIds, lock = false) {
    if (!productIds.length) return new Map();
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT p.product_id, p.name, p.price, p.currency, COALESCE(s.on_hand - s.reserved, 0) AS stock FROM products p LEFT JOIN inventory_skus s ON s.product_id = p.product_id WHERE p.product_id IN (?) ORDER BY p.product_id" +
        (lock ? " FOR UPDATE" : ""),
      [[...new Set(productIds)].sort()]
    );
    return new Map(
      rows.map((row) => [
        String(row.product_id),
        {
          id: String(row.product_id),
          name: String(row.name),
          price: Number(row.price),
          currency: String(row.currency),
          stock: Number(row.stock),
        },
      ])
    );
  },
};
