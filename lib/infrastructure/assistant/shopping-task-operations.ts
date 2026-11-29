import { runShoppingReAct } from "@/lib/agent/auto-shopping";
import { submitAiOrder } from "@/lib/repository/order-service";
import { createPaymentLink } from "@/lib/repository/payment-link-service";
import type { ShoppingTaskOperations } from "@/lib/ports/shopping-task-operations";

export const shoppingTaskOperations: ShoppingTaskOperations = {
  runPreparation: runShoppingReAct,
  submitOrder: submitAiOrder,
  createPaymentLink,
};
