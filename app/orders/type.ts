import type { UserOrderView } from "@/contracts/orders";

export type { UserOrderView };

/** 订单列表接口返回结构 */
export type OrdersResponse = {
  orders: UserOrderView[];
};
