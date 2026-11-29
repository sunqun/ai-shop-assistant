import "server-only";
import { createShoppingTaskUseCases } from "@/lib/application/shopping-tasks/use-cases";
import { shoppingTaskRepository } from "@/lib/infrastructure/repositories/shopping-task-repository";

export const shoppingTaskUseCases = createShoppingTaskUseCases(shoppingTaskRepository);
