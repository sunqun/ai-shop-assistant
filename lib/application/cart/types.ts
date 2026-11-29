export type CartSource = "WEB" | "AI";
export type CartMutationItem = { id?: unknown; quantity?: unknown };

export type ReconcileCartInput = {
  userid: string;
  items: CartMutationItem[];
  idempotencyKey: string;
  source: CartSource;
};

export type UserCartItem = {
  skuId: string;
  productId: string;
  requestedQuantity: number;
  allocatedQuantity: number;
  unavailableQuantity: number;
};

export type UserCartView = {
  cartId: string;
  source: CartSource;
  cartVersion: number;
  expiresAt: string | null;
  items: UserCartItem[];
};

export type ReconcileCartResult = {
  cartId: string;
  source: CartSource;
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
