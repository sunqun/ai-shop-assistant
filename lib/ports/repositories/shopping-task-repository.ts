import type { ShoppingTask, ShoppingTaskData } from "@/lib/shop-task/shopping-task-types";
import type { TaskRecord } from "@/lib/domain/shopping-tasks/types";

export type ShoppingTaskCreateInput = {
  userid: string;
  query: string;
  idempotencyKey: string;
  data?: ShoppingTaskData;
};

export type ShoppingTaskPersistence = {
  create(input: ShoppingTaskCreateInput): Promise<TaskRecord>;
  get(userid: string, taskId: string): Promise<TaskRecord>;
  getActive(userid: string): Promise<TaskRecord | null>;
  update(userid: string, taskId: string, mutate: (task: TaskRecord) => void): Promise<TaskRecord>;
  toView(task: TaskRecord): ShoppingTask;
  isOperationStale(task: TaskRecord): boolean;
};

export type ShoppingTaskRepository<TCreateInput, TTask, TRecord, TAction, TConfirmation> = {
  create(input: TCreateInput): Promise<TTask>;
  get(userid: string, taskId: string): Promise<TRecord>;
  getActive(userid: string): Promise<TRecord | null>;
  update<T>(userid: string, taskId: string, mutate: (task: TRecord) => Promise<T> | T): Promise<TRecord>;
  act(userid: string, taskId: string, action: TAction, confirmation?: TConfirmation): Promise<TTask>;
  toView(task: TRecord): TTask;
};
