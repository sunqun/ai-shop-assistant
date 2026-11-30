import "server-only";
import { createOrderSubmissionUseCases } from "@/lib/application/orders/use-cases";
import { createOrderQueryUseCases } from "@/lib/application/orders/query-use-cases";
import { commerceDependencies } from "./commerce-dependencies";

export const orderSubmissionUseCases = createOrderSubmissionUseCases(commerceDependencies);
export const orderQueryUseCases = createOrderQueryUseCases(commerceDependencies);
