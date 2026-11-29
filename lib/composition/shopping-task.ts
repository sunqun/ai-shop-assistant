import "server-only";
import { createShoppingTaskService } from "@/lib/application/shopping-tasks/service";
import { createShoppingTaskUseCases } from "@/lib/application/shopping-tasks/use-cases";
import { runShoppingReAct } from "@/lib/agent/auto-shopping";
import { orderSubmissionUseCases } from "@/lib/composition/orders";
import { paymentLinkUseCases } from "@/lib/composition/payment-links";
import type { ShoppingTaskOperations } from "@/lib/ports/shopping-task-operations";
import { userRepository } from "@/lib/infrastructure/repositories/user-repository";
import { shoppingTaskPersistence } from "@/lib/infrastructure/repositories/shopping-task-repository";

const shoppingTaskOperations: ShoppingTaskOperations = {
  runPreparation: runShoppingReAct,
  submitOrder: orderSubmissionUseCases.submitAiOrder,
  createPaymentLink: async (input) => {
    const link = await paymentLinkUseCases.create(input);
    return { urlToken: link.urlToken };
  },
};

const service = createShoppingTaskService(shoppingTaskOperations, shoppingTaskPersistence, userRepository);

export const shoppingTaskUseCases = createShoppingTaskUseCases({
  ...shoppingTaskPersistence,
  create: service.createShoppingTask,
  act: service.actOnShoppingTask,
});

export const createShoppingTask = shoppingTaskUseCases.create;
export const actOnShoppingTask = shoppingTaskUseCases.act;
