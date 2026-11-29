import { submitAiOrder, submitWebOrder } from "@/lib/repository/order-service";
import type { OrderSubmissionPort } from "@/lib/ports/order-submission";

export const orderSubmissionRepository: OrderSubmissionPort = {
  submitWebOrder,
  submitAiOrder,
};
