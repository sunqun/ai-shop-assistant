import type { RowDataPacket } from "mysql2/promise";
import type { TaskRecord, ShoppingPhase, ShoppingTaskData } from "@/lib/domain/shopping-tasks/types";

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

