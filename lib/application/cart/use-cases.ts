import type { CartPort } from "@/lib/ports/cart";

export function createCartUseCases(port: CartPort) {
  return {
    reconcile: (input: Parameters<CartPort["reconcile"]>[0]) => port.reconcile(input),
    getUserCart: (userid: string, source: Parameters<CartPort["getUserCart"]>[1]) =>
      port.getUserCart(userid, source),
  };
}
