import { getUserOrder, listUserOrders } from "@/lib/repository/order-service";
import type { OrderQueryPort } from "@/lib/ports/order-query";

export const orderQueryRepository: OrderQueryPort = {
  listUserOrders,
  getUserOrder,
};
