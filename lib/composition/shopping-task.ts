import "server-only";
import { createShoppingTaskService } from "@/lib/application/shopping-tasks/service";
import { createShoppingTaskUseCases } from "@/lib/application/shopping-tasks/use-cases";
import { shoppingTaskOperations } from "@/lib/infrastructure/assistant/shopping-task-operations";
import { userRepository } from "@/lib/infrastructure/repositories/user-repository";
import { shoppingTaskPersistence } from "@/lib/infrastructure/repositories/shopping-task-repository";

const service = createShoppingTaskService(shoppingTaskOperations, shoppingTaskPersistence, userRepository);

export const shoppingTaskUseCases = createShoppingTaskUseCases({
  ...shoppingTaskPersistence,
  create: service.createShoppingTask,
  act: service.actOnShoppingTask,
});

export const createShoppingTask = shoppingTaskUseCases.create;
export const actOnShoppingTask = shoppingTaskUseCases.act;
