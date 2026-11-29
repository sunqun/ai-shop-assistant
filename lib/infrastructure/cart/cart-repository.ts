import { getUserCart, reconcileCart } from "@/lib/repository/cart-service";
import type { CartPort } from "@/lib/ports/cart";

export const cartRepository: CartPort = {
  reconcile: reconcileCart,
  getUserCart,
};
