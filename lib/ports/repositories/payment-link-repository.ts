import type { PaymentLinkOrderResult, PaymentLinkView } from "@/lib/application/payment-links/types";

export type CreatePaymentLinkInput = {
  userid: string;
  productId: string;
  quantity: number;
  linkId?: string;
};

export interface PaymentLinkRepository {
  create(input: CreatePaymentLinkInput): Promise<PaymentLinkView>;
  list(userid: string): Promise<PaymentLinkView[]>;
  delete(userid: string, linkId: string): Promise<void>;
  get(token: string): Promise<{ view: PaymentLinkView; ownerId: string; cartToken: string }>;
  submitOrder(input: {
    token: string;
    paymentPassword: string;
    idempotencyKey: string;
  }): Promise<PaymentLinkOrderResult>;
}
