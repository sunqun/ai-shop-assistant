import type {
  ReconcileCartInput,
  ReconcileCartResult,
  UserCartView,
  CartSource,
} from "@/lib/application/cart/types";

export type CartPort = {
  reconcile(input: ReconcileCartInput): Promise<ReconcileCartResult>;
  getUserCart(userid: string, source: CartSource): Promise<UserCartView>;
};
