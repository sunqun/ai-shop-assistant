import "server-only";
import { createPaymentLinkUseCases } from "@/lib/application/payment-links/use-cases";
import { paymentLinkRepository } from "@/lib/infrastructure/repositories/payment-link-repository";
import { commerceDependencies } from "./commerce-dependencies";

export const paymentLinkUseCases = createPaymentLinkUseCases(
  commerceDependencies,
  paymentLinkRepository
);
