import type { TaskRecord, ShoppingTaskData, ShoppingTask } from "@/lib/domain/shopping-tasks/types";
import type { TransactionContext } from "@/lib/ports/transaction";
export type ShoppingTaskCreateInput = { userid: string; query: string; idempotencyKey: string; data?: ShoppingTaskData };
export type ShoppingTaskRepository = {
  get(tx: TransactionContext, userid: string, taskId: string, lock?: boolean): Promise<TaskRecord | null>;
  active(tx: TransactionContext, userid: string): Promise<TaskRecord | null>;
  byRequest(tx: TransactionContext, userid: string, key: string): Promise<TaskRecord | null>;
  insert(tx: TransactionContext, task: TaskRecord, key: string): Promise<boolean>;
  save(tx: TransactionContext, task: TaskRecord): Promise<void>;
  quoteTask(tx: TransactionContext, userid: string, quoteId: string): Promise<string | null>;
};
export type ShoppingTaskPersistence = {
  create(input: ShoppingTaskCreateInput): Promise<TaskRecord>;
  get(userid: string, taskId: string): Promise<TaskRecord>;
  getActive(userid: string): Promise<TaskRecord | null>;
  update(userid: string, taskId: string, mutate: (task: TaskRecord) => void): Promise<TaskRecord>;
  toView(task: TaskRecord): ShoppingTask;
  isOperationStale(task: TaskRecord): boolean;
};
