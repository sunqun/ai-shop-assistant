import "server-only";
import { createFlashSaleUseCases } from "@/lib/application/flash-sale/use-cases";
import { flashSaleRepository } from "@/lib/infrastructure/repositories/flash-sale-repository";
import { shoppingTaskRepository } from "@/lib/infrastructure/repositories/shopping-task-repository";
import { commerceDependencies } from "./commerce-dependencies";

export const flashSaleUseCases = createFlashSaleUseCases(commerceDependencies, flashSaleRepository, shoppingTaskRepository);
