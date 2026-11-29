import type { OrderQueryPort } from "@/lib/ports/order-query";

export function createOrderQueryUseCases(port: OrderQueryPort) {
  return {
    listUserOrders: (userid: string) => port.listUserOrders(userid),
    getUserOrder: (userid: string, orderGroupId: string) => port.getUserOrder(userid, orderGroupId),
  };
}
