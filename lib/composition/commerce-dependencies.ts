import "server-only";
import type { CommerceDependencies } from "@/lib/ports/commerce";
import { transactions } from "@/lib/infrastructure/transaction";
import { commerceRuntime } from "@/lib/infrastructure/commerce-runtime";
import { cartRepository } from "@/lib/infrastructure/repositories/cart-repository";
import { inventoryRepository } from "@/lib/infrastructure/repositories/inventory-repository";
import { quoteRepository } from "@/lib/infrastructure/repositories/quote-repository";
import { orderRepository } from "@/lib/infrastructure/repositories/order-repository";
import { commerceFactsRepository } from "@/lib/infrastructure/repositories/commerce-facts-repository";

export const commerceDependencies: CommerceDependencies = {
  transactions,
  runtime: commerceRuntime,
  carts: cartRepository,
  inventory: inventoryRepository,
  quotes: quoteRepository,
  orders: orderRepository,
  facts: commerceFactsRepository,
};
