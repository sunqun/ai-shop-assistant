import "server-only";
import { createShoppingTaskService } from "@/lib/application/shopping-tasks/service";
import { runShoppingReAct } from "@/lib/composition/shopping-preparation";
import { orderSubmissionUseCases } from "@/lib/composition/orders";
import { paymentLinkUseCases } from "@/lib/composition/payment-links";
import type { ShoppingTaskOperations } from "@/lib/ports/shopping-task-operations";
import { userRepository } from "@/lib/infrastructure/repositories/user-repository";
import { shoppingTaskPersistence } from "@/lib/composition/shopping-task-persistence";
import { commerceRuntime } from "@/lib/infrastructure/commerce-runtime";

const shoppingTaskOperations: ShoppingTaskOperations = {
  runPreparation: runShoppingReAct,
  submitOrder: orderSubmissionUseCases.submitAiOrder,
  createPaymentLink: async (input) => {
    const link = await paymentLinkUseCases.create(input);
    return { urlToken: link.urlToken };
  },
};

const service = createShoppingTaskService(shoppingTaskOperations, shoppingTaskPersistence, userRepository, commerceRuntime);

export const shoppingTaskUseCases = {
  ...shoppingTaskPersistence,
  create: service.createShoppingTask,
  act: service.actOnShoppingTask,
};

export const createShoppingTask = shoppingTaskUseCases.create;
export const actOnShoppingTask = shoppingTaskUseCases.act;
