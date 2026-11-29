import { randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { getDbPool } from "@/lib/repository/db";
import { ShoppingTaskError } from "@/lib/domain/shopping-tasks/errors";
import { isOperationStale, taskView } from "@/lib/domain/shopping-tasks/state-machine";
import type { TaskRecord } from "@/lib/domain/shopping-tasks/types";
import {
  TERMINAL_PHASES,
  type ShoppingPhase,
  type ShoppingTaskData,
} from "@/lib/domain/shopping-tasks/types";

function timestamp(value: unknown): string | null {
  return value ? new Date(value as string | Date).toISOString() : null;
}

export function fromRow(row: RowDataPacket): TaskRecord {
  return {
    taskId: String(row.task_id),
    userid: String(row.userid),
    query: String(row.query_text),
    phase: row.phase as ShoppingPhase,
    revision: Number(row.revision),
    data: (typeof row.data_json === "string" ? JSON.parse(row.data_json) : row.data_json) as ShoppingTaskData,
    commitAfter: timestamp(row.commit_after),
    operationToken: row.operation_token ?? null,
    operationStartedAt: timestamp(row.operation_started_at),
    activeUser: row.active_user ?? null,
  };
}

export async function getTask(userid: string, taskId: string): Promise<TaskRecord> {
  const [rows] = await getDbPool().query<RowDataPacket[]>(
    "SELECT * FROM shopping_tasks WHERE task_id = ? AND userid = ?",
    [taskId, userid],
  );
  if (!rows[0]) throw new ShoppingTaskError("TASK_NOT_FOUND", "购物任务不存在。", 404);
  return fromRow(rows[0]);
}

export async function getActiveTask(userid: string): Promise<TaskRecord | null> {
  const [rows] = await getDbPool().query<RowDataPacket[]>(
    "SELECT * FROM shopping_tasks WHERE active_user = ?",
    [userid],
  );
  return rows[0] ? fromRow(rows[0]) : null;
}

export async function updateTask(
  userid: string,
  taskId: string,
  change: (task: TaskRecord) => void,
): Promise<TaskRecord> {
  const connection = await getDbPool().getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query<RowDataPacket[]>(
      "SELECT * FROM shopping_tasks WHERE task_id = ? AND userid = ? FOR UPDATE",
      [taskId, userid],
    );
    if (!rows[0]) throw new ShoppingTaskError("TASK_NOT_FOUND", "购物任务不存在。", 404);
    const task = fromRow(rows[0]);
    change(task);
    task.revision += 1;
    await connection.execute(
      `UPDATE shopping_tasks SET phase = ?, revision = ?, data_json = ?, commit_after = ?,
       operation_token = ?, operation_started_at = ?, active_user = ? WHERE task_id = ?`,
      [
        task.phase,
        task.revision,
        JSON.stringify(task.data),
        task.commitAfter ? new Date(task.commitAfter) : null,
        task.operationToken,
        task.operationStartedAt ? new Date(task.operationStartedAt) : null,
        TERMINAL_PHASES.includes(task.phase) ? null : task.activeUser,
        taskId,
      ],
    );
    await connection.commit();
    return task;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function createTask(input: {
  userid: string;
  query: string;
  idempotencyKey: string;
  data?: ShoppingTaskData;
}): Promise<TaskRecord> {
  const pool = getDbPool();
  try {
    await pool.execute(
      `INSERT INTO shopping_tasks (task_id, userid, request_key, query_text, data_json, active_user)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [randomUUID(), input.userid, input.idempotencyKey, input.query, JSON.stringify(input.data ?? {}), input.userid],
    );
  } catch (error) {
    if ((error as { code?: string }).code !== "ER_DUP_ENTRY") throw error;
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT * FROM shopping_tasks WHERE userid = ? AND request_key = ?",
    [input.userid, input.idempotencyKey],
  );
  if (!rows[0]) throw new ShoppingTaskError("ACTIVE_TASK_EXISTS", "已有购物任务正在执行，请先完成或取消当前任务。");
  const task = fromRow(rows[0]);
  if (task.query !== input.query)
    throw new ShoppingTaskError("IDEMPOTENCY_KEY_REUSED", "同一请求标识不能用于不同购物需求。");
  return task;
}

export async function assertNotTaskQuote(userid: string, quoteId: string): Promise<void> {
  const [rows] = await getDbPool().query<RowDataPacket[]>(
    "SELECT task_id FROM shopping_tasks WHERE userid = ? AND JSON_UNQUOTE(JSON_EXTRACT(data_json, '$.quote.quote.quoteId')) = ? LIMIT 1",
    [userid, quoteId],
  );
  if (rows.length) throw new ShoppingTaskError("TASK_CONFIRM_REQUIRED", "请通过当前购物任务确认订单。");
}

export { isOperationStale, taskView };
