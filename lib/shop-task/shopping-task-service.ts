import { createShoppingTaskService } from "@/lib/application/shopping-tasks/service";
import { shoppingTaskOperations } from "@/lib/infrastructure/assistant/shopping-task-operations";
import * as taskStore from "@/lib/shop-task/shopping-task-store";
import type { ShoppingTaskPersistence } from "@/lib/ports/repositories/shopping-task-repository";
import { userRepository } from "@/lib/infrastructure/repositories/user-repository";

const persistence: ShoppingTaskPersistence = {
  create: (...args) => taskStore.createTask(...args),
  get: (...args) => taskStore.getTask(...args),
  getActive: (...args) => taskStore.getActiveTask(...args),
  update: (...args) => taskStore.updateTask(...args),
  toView: (...args) => taskStore.taskView(...args),
  isOperationStale: (...args) => taskStore.isOperationStale(...args),
};

const service = createShoppingTaskService(shoppingTaskOperations, persistence, userRepository);

export const createShoppingTask = service.createShoppingTask;
export const actOnShoppingTask = service.actOnShoppingTask;
export type { ShoppingTaskAction } from "@/lib/application/shopping-tasks/service";
