import "server-only";
import { createOrderSubmissionUseCases } from "@/lib/application/orders/use-cases";
import { createOrderQueryUseCases } from "@/lib/application/orders/query-use-cases";
import { orderSubmissionRepository } from "@/lib/infrastructure/orders/order-submission-repository";
import { orderQueryRepository } from "@/lib/infrastructure/orders/order-query-repository";

export const orderSubmissionUseCases = createOrderSubmissionUseCases(orderSubmissionRepository);
export const orderQueryUseCases = createOrderQueryUseCases(orderQueryRepository);
