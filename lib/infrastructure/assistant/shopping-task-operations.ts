import { runShoppingReAct } from "@/lib/agent/auto-shopping";
import { orderSubmissionRepository } from "@/lib/infrastructure/orders/order-submission-repository";
import { paymentLinkRepository } from "@/lib/infrastructure/repositories/payment-link-repository";
import type { ShoppingTaskOperations } from "@/lib/ports/shopping-task-operations";

export const shoppingTaskOperations: ShoppingTaskOperations = {
  runPreparation: runShoppingReAct,
  submitOrder: orderSubmissionRepository.submitAiOrder,
  createPaymentLink: async (input) => {
    const link = await paymentLinkRepository.create(input);
    return { urlToken: link.urlToken };
  },
};
