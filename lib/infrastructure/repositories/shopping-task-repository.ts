import * as taskStore from "@/lib/infrastructure/repositories/shopping-task-persistence";
import type { ShoppingTaskPersistence } from "@/lib/ports/repositories/shopping-task-repository";

export const shoppingTaskPersistence: ShoppingTaskPersistence = {
  create: (...args) => taskStore.createTask(...args),
  get: (...args) => taskStore.getTask(...args),
  getActive: (...args) => taskStore.getActiveTask(...args),
  update: (...args) => taskStore.updateTask(...args),
  toView: (...args) => taskStore.taskView(...args),
  isOperationStale: (...args) => taskStore.isOperationStale(...args),
};

export const shoppingTaskQuoteGuard = {
  assertNotTaskQuote: taskStore.assertNotTaskQuote,
};
