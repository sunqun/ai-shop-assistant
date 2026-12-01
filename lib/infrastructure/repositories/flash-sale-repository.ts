import "server-only";
import type { RowDataPacket } from "mysql2/promise";
import type { FlashSaleRepository } from "@/lib/ports/repositories/flash-sale-repository";
import type { FlashSaleReservation } from "@/lib/domain/flash-sale/types";
import { transactionConnection } from "@/lib/infrastructure/transaction";
import { dateString, jsonValue } from "./commerce-mapping";

function fromRow(row: RowDataPacket): FlashSaleReservation {
  return {
    reservationId: String(row.reservation_id), userid: String(row.userid),
    shoppingTaskId: String(row.shopping_task_id), requestKey: String(row.request_key),
    productId: String(row.product_id), productName: String(row.product_name),
    executeAt: dateString(row.execute_at)!, status: row.status,
    price: jsonValue(row.price_json), operationToken: row.operation_token,
    operationStartedAt: dateString(row.operation_started_at),
    orderGroupId: row.order_group_id, errorCode: row.error_code, revision: Number(row.revision),
  };
}

export const flashSaleRepository: FlashSaleRepository = {
  async get(tx, userid, id, lock = false) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT * FROM flash_sale_reservations WHERE userid = ? AND reservation_id = ?" + (lock ? " FOR UPDATE" : ""), [userid, id]);
    return rows[0] ? fromRow(rows[0]) : null;
  },
  async byRequest(tx, userid, key) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT * FROM flash_sale_reservations WHERE userid = ? AND request_key = ?", [userid, key]);
    return rows[0] ? fromRow(rows[0]) : null;
  },
  async active(tx, userid) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT * FROM flash_sale_reservations WHERE userid = ? AND status IN ('scheduled', 'processing', 'ordered') ORDER BY created_at DESC LIMIT 1", [userid]);
    return rows[0] ? fromRow(rows[0]) : null;
  },
  async list(tx, userid) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT * FROM flash_sale_reservations WHERE userid = ? ORDER BY created_at DESC LIMIT 20", [userid]);
    return rows.map(fromRow);
  },
  async insert(tx, row) {
    await transactionConnection(tx).execute(
      "INSERT INTO flash_sale_reservations (reservation_id, userid, shopping_task_id, request_key, product_id, product_name, execute_at, status, price_json, revision) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [row.reservationId, row.userid, row.shoppingTaskId, row.requestKey, row.productId, row.productName, new Date(row.executeAt), row.status, JSON.stringify(row.price), row.revision]);
  },
  async save(tx, row) {
    await transactionConnection(tx).execute(
      "UPDATE flash_sale_reservations SET status = ?, operation_token = ?, operation_started_at = ?, order_group_id = ?, error_code = ?, revision = ? WHERE reservation_id = ? AND userid = ?",
      [row.status, row.operationToken, row.operationStartedAt ? new Date(row.operationStartedAt) : null, row.orderGroupId, row.errorCode, row.revision, row.reservationId, row.userid]);
  },
  async due(tx, now, staleBefore, limit) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT * FROM flash_sale_reservations WHERE (status = 'scheduled' AND execute_at <= ?) OR (status = 'processing' AND operation_started_at <= ?) ORDER BY execute_at, reservation_id LIMIT ? FOR UPDATE",
      [new Date(now), new Date(staleBefore), limit]);
    return rows.map(fromRow);
  },
  async sku(tx, productId) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT sku_id FROM inventory_skus WHERE product_id = ?", [productId]);
    return rows[0] ? String(rows[0].sku_id) : null;
  },
  async purchases(tx, productId) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      "SELECT userid FROM flash_sale_purchases WHERE product_id = ? ORDER BY sale_slot FOR UPDATE", [productId]);
    return rows.map((row) => ({ userid: String(row.userid) }));
  },
  async purchase(tx, row, orderGroupId, slot) {
    await transactionConnection(tx).execute(
      "INSERT INTO flash_sale_purchases (product_id, sale_slot, userid, reservation_id, order_group_id) VALUES (?, ?, ?, ?, ?)",
      [row.productId, slot, row.userid, row.reservationId, orderGroupId]);
  },
};
