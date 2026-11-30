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
