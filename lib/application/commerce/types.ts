export type ReconcileCartResult = {
  cartId: string;
  source: "WEB" | "AI";
  cartVersion: number;
  expiresAt: string;
  split: boolean;
  fullyOutOfStock: boolean;
  allocations: Array<{
    skuId: string;
    quantity: number;
    allocatedQuantity: number;
    unavailableQuantity: number;
  }>;
  quote: { status: "needs_requote"; code: "QUOTE_REQUIRED" };
};
