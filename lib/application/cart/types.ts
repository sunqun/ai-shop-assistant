import type { CartSource, CartItem } from "@/lib/domain/commerce/models";
export type { CartSource } from "@/lib/domain/commerce/models";
export type CartMutationItem = { id?: unknown; quantity?: unknown };

export type ReconcileCartInput = {
  userid: string;
  items: CartMutationItem[];
  idempotencyKey: string;
  source: CartSource;
};

export type UserCartItem = CartItem;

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
