import type { TaskRecord } from "./types";
import { TERMINAL_PHASES } from "./types";
import { ShoppingTaskError } from "./errors";
export function completeTaskMutation(task: TaskRecord) {
  task.revision += 1;
  if (TERMINAL_PHASES.includes(task.phase)) task.activeUser = null;
}
export function assertTaskRequest(task: TaskRecord, query: string) {
  if (task.query !== query) throw new ShoppingTaskError("IDEMPOTENCY_KEY_REUSED", "同一请求标识不能用于不同购物需求。");
}
