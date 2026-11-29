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
  quote: unknown;
  order: unknown;
};
