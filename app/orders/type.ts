import type { UserOrderView } from "@/lib/application/orders/types";

export type { UserOrderView };

/** 订单列表接口返回结构 */
export type OrdersResponse = {
  orders: UserOrderView[];
};
