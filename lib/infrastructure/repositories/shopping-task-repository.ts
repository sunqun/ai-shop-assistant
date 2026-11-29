import * as taskService from "@/lib/shop-task/shopping-task-service";
import * as taskStore from "@/lib/shop-task/shopping-task-store";
import type { ShoppingTaskRepository } from "@/lib/ports/repositories/shopping-task-repository";
import type { ShoppingTaskPersistence } from "@/lib/ports/repositories/shopping-task-repository";
import type { ShoppingTask } from "@/lib/shop-task/shopping-task-types";
import type { ShoppingTaskAction } from "@/lib/shop-task/shopping-task-service";
import type { TaskRecord } from "@/lib/shop-task/shopping-task-store";

export const shoppingTaskPersistence: ShoppingTaskPersistence = {
  create: (...args) => taskStore.createTask(...args),
  get: (...args) => taskStore.getTask(...args),
  getActive: (...args) => taskStore.getActiveTask(...args),
  update: (...args) => taskStore.updateTask(...args),
  toView: (...args) => taskStore.taskView(...args),
  isOperationStale: (...args) => taskStore.isOperationStale(...args),
};

type CreateInput = Parameters<typeof taskService.createShoppingTask>[0];
type Confirmation = { cartVersion: number; quoteId: string } | undefined;

export const shoppingTaskRepository: ShoppingTaskRepository<
  CreateInput,
  ShoppingTask,
  TaskRecord,
  ShoppingTaskAction,
  Confirmation
> = {
  create: (...args) => taskService.createShoppingTask(...args),
  get: (...args) => taskStore.getTask(...args),
  getActive: (...args) => taskStore.getActiveTask(...args),
  update: (...args) => taskStore.updateTask(...args),
  act: (...args) => taskService.actOnShoppingTask(...args),
  toView: (...args) => taskStore.taskView(...args),
};
