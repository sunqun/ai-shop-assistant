import type { CommerceDependencies } from "@/lib/ports/commerce";
import { orderView } from "@/lib/domain/commerce/cart-rules";

export function createOrderQueryUseCases(deps: CommerceDependencies) {
  return {
    listUserOrders: (userid: string) =>
      deps.transactions.read(async (tx) => (await deps.orders.list(tx, userid)).map(orderView)),
    getUserOrder: (userid: string, orderGroupId: string) =>
      deps.transactions.read(async (tx) => {
        const records = await deps.orders.list(tx, userid, orderGroupId);
        return records[0] ? orderView(records[0]) : null;
      }),
  };
}
