import "server-only";
import type { RowDataPacket } from "mysql2/promise";
import type { OrderHistoryRecord, OrderSnapshot } from "@/lib/domain/commerce/models";
import type { OrderRepository } from "@/lib/ports/repositories/commerce-repositories";
import { transactionConnection } from "@/lib/infrastructure/transaction";
import { dateString, jsonValue } from "./commerce-mapping";

export const orderRepository: OrderRepository = {
  async find(tx, userid, key) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT order_group_id, cart_id, cart_version, quote_id, source, response_json FROM order_groups WHERE userid = ? AND idempotency_key = ? FOR UPDATE",
      [userid, key]
    );
    const row = rows[0];
    if (!row) return null;
    const response = row.response_json == null ? null : jsonValue<OrderSnapshot>(row.response_json);
    return {
      orderGroupId: String(row.order_group_id),
      cartId: String(row.cart_id),
      cartVersion: Number(row.cart_version),
      quoteId: String(row.quote_id),
      source: row.source,
      response: response
        ? {
            orderGroupId: response.orderGroupId,
            source: response.source,
            orders: response.orders,
            audit: response.audit,
          }
        : null,
    };
  },
  async orderIds(tx, groupId) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT order_id FROM orders WHERE order_group_id = ? ORDER BY order_id",
      [groupId]
    );
    return rows.map((row) => ({ orderId: String(row.order_id) }));
  },
  async insert(tx, input) {
    const connection = transactionConnection(tx);
    const response = input.response;
    const orderId = response.orders[0].orderId;
    await connection.execute(
      "INSERT INTO order_groups (order_group_id, userid, cart_id, cart_version, source, quote_id, idempotency_key, response_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [
        response.orderGroupId,
        input.userid,
        input.cartId,
        input.cartVersion,
        response.source,
        input.quoteId,
        input.idempotencyKey,
        JSON.stringify(response),
      ]
    );
    await connection.execute("INSERT INTO orders (order_id, order_group_id) VALUES (?, ?)", [
      orderId,
      response.orderGroupId,
    ]);
    for (const item of input.items)
      await connection.execute(
        "INSERT INTO order_items (order_id, sku_id, quantity, unit_price_minor, product_name_snapshot) VALUES (?, ?, ?, ?, ?)",
        [orderId, item.skuId, item.quantity, item.unitPriceMinor, item.productName]
      );
    await connection.execute(
      "INSERT INTO order_audit_events (event_id, order_group_id, event_type, provenance, details_json) VALUES (?, ?, 'ORDER_CREATED', ?, ?)",
      [
        input.auditId,
        response.orderGroupId,
        response.audit.provenance,
        JSON.stringify({
          userId: input.userid,
          cartId: input.cartId,
          quoteId: input.quoteId,
          source: response.source,
        }),
      ]
    );
  },
  async list(tx, userid, groupId) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT og.order_group_id, og.userid, og.idempotency_key, og.source, og.created_at, q.shopping_task_id AS quote_task_id, st.userid AS task_owner_id, q.subtotal_minor, q.discount_minor, q.shipping_minor, q.total_minor, q.promotion, oi.sku_id, oi.quantity, oi.unit_price_minor, oi.product_name_snapshot AS product_name FROM order_groups og INNER JOIN cart_quotes q ON q.quote_id = og.quote_id INNER JOIN orders o ON o.order_group_id = og.order_group_id INNER JOIN order_items oi ON oi.order_id = o.order_id LEFT JOIN shopping_tasks st ON st.task_id = q.shopping_task_id WHERE og.userid = ?" +
        (groupId ? " AND og.order_group_id = ?" : "") +
        " ORDER BY og.created_at DESC, og.order_group_id DESC, oi.sku_id ASC",
      groupId ? [userid, groupId] : [userid]
    );
    const groups = new Map<string, OrderHistoryRecord>();
    for (const row of rows) {
      const id = String(row.order_group_id);
      let group = groups.get(id);
      if (!group) {
        group = {
          orderGroupId: id,
          userid: String(row.userid),
          idempotencyKey: String(row.idempotency_key),
          source: row.source,
          createdAt: dateString(row.created_at)!,
          quoteTaskId: row.quote_task_id ?? null,
          taskOwnerId: row.task_owner_id ?? null,
          subtotalMinor: Number(row.subtotal_minor),
          discountMinor: Number(row.discount_minor),
          shippingMinor: Number(row.shipping_minor),
          totalMinor: Number(row.total_minor),
          promotion: String(row.promotion),
          items: [],
        };
        groups.set(id, group);
      }
      group.items.push({
        skuId: String(row.sku_id),
        productName: row.product_name ?? null,
        quantity: Number(row.quantity),
        unitPriceMinor: Number(row.unit_price_minor),
      });
    }
    return [...groups.values()];
  },
};
