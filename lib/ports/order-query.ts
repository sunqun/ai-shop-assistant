import type { UserOrderView } from "@/lib/application/orders/types";

export type OrderQueryPort = {
  listUserOrders(userid: string): Promise<UserOrderView[]>;
  getUserOrder(userid: string, orderGroupId: string): Promise<UserOrderView | null>;
};
