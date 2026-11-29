import "server-only";
import type { RowDataPacket } from "mysql2/promise";
import type { ShoppingTaskRepository } from "@/lib/ports/repositories/shopping-task-repository";
import { transactionConnection } from "@/lib/infrastructure/transaction";
import { fromRow } from "./shopping-task-mapping";
export const shoppingTaskRepository: ShoppingTaskRepository = {
  async get(tx, userid, taskId, lock = false) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>(
      `SELECT * FROM shopping_tasks WHERE task_id = ? AND userid = ?${lock ? " FOR UPDATE" : ""}`, [taskId, userid]);
    return rows[0] ? fromRow(rows[0]) : null;
  },
  async active(tx, userid) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>("SELECT * FROM shopping_tasks WHERE active_user = ?", [userid]);
    return rows[0] ? fromRow(rows[0]) : null;
  },
  async byRequest(tx, userid, key) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>("SELECT * FROM shopping_tasks WHERE userid = ? AND request_key = ?", [userid, key]);
    return rows[0] ? fromRow(rows[0]) : null;
  },
  async insert(tx, task, key) {
    try {
      await transactionConnection(tx).execute("INSERT INTO shopping_tasks (task_id, userid, request_key, query_text, data_json, active_user) VALUES (?, ?, ?, ?, ?, ?)",
        [task.taskId, task.userid, key, task.query, JSON.stringify(task.data), task.activeUser]);
      return true;
    } catch (error) {
      if ((error as { code?: string }).code === "ER_DUP_ENTRY") return false;
      throw error;
    }
  },
  async save(tx, task) {
    await transactionConnection(tx).execute(
      "UPDATE shopping_tasks SET phase = ?, revision = ?, data_json = ?, commit_after = ?, operation_token = ?, operation_started_at = ?, active_user = ? WHERE task_id = ? AND userid = ?",
      [task.phase, task.revision, JSON.stringify(task.data), task.commitAfter ? new Date(task.commitAfter) : null,
       task.operationToken, task.operationStartedAt ? new Date(task.operationStartedAt) : null, task.activeUser, task.taskId, task.userid]);
  },
  async quoteTask(tx, userid, quoteId) {
    const [rows] = await transactionConnection(tx).query<RowDataPacket[]>("SELECT task_id FROM shopping_tasks WHERE userid = ? AND JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.quote.quote.quoteId')) = ? LIMIT 1", [userid, quoteId]);
    return rows[0] ? String(rows[0].task_id) : null;
  },
};
