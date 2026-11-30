export type SubmitWebOrderInput = {
  userid: string;
  cartVersion: number;
  quoteId: string;
  idempotencyKey: string;
};
export type SubmitAiOrderInput = SubmitWebOrderInput & { mcpAuthorized?: boolean };
export type OrderResult = import("@/lib/domain/commerce/models").OrderSnapshot<"AI">;
export type WebOrderResult = import("@/lib/domain/commerce/models").OrderSnapshot<"WEB">;

export type UserOrderView = {
  orderGroupId: string;
  source: "WEB" | "AI";
  shoppingTaskId: string | null;
  aiOrder: boolean;
  createdAt: string;
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  totalMinor: number;
  items: Array<{
    skuId: string;
    productName: string;
    quantity: number;
    unitPriceMinor: number;
  }>;
};
