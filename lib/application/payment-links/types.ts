export type PaymentLinkView = {
  linkId: string;
  token: string;
  urlToken: string;
  username: string;
  product: { id: string; name: string; price: number; currency: string; stock: number };
  quantity: number;
  createdAt: string;
};

export type PaymentLinkOrderResult = {
  link: PaymentLinkView;
  quote: import("@/lib/application/quotes/types").QuoteResult;
  order: import("@/lib/application/orders/types").OrderResult;
};

export type CreatePaymentLinkInput = {
  userid: string;
  productId: string;
  quantity: number;
  linkId?: string;
};
export type SubmitPaymentLinkInput = {
  token: string;
  paymentPassword: string;
  idempotencyKey: string;
};
export type PaymentLinkRecord = {
  linkId: string;
  token: string;
  userid: string;
  cartToken: string;
  productId: string;
  quantity: number;
  username: string;
  createdAt: string;
  deletedAt: string | null;
};
export type PaymentLinkReceipt = {
  linkId: string;
  idempotencyKey: string;
  result: PaymentLinkOrderResult;
};
