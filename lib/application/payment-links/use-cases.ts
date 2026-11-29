import type { PaymentLinkRepository } from "@/lib/ports/repositories/payment-link-repository";
import type { PaymentLinkOrderResult, PaymentLinkView } from "./types";

export function createPaymentLinkUseCases(repository: PaymentLinkRepository) {
  return {
    create(input: Parameters<PaymentLinkRepository["create"]>[0]): Promise<PaymentLinkView> {
      return repository.create(input);
    },
    list(userid: string): Promise<PaymentLinkView[]> {
      return repository.list(userid);
    },
    delete(userid: string, linkId: string): Promise<void> {
      return repository.delete(userid, linkId);
    },
    get(token: string): ReturnType<PaymentLinkRepository["get"]> {
      return repository.get(token);
    },
    submitOrder(input: Parameters<PaymentLinkRepository["submitOrder"]>[0]): Promise<PaymentLinkOrderResult> {
      return repository.submitOrder(input);
    },
  };
}
