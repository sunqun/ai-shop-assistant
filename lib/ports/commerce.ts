import type { CartSource } from "@/lib/domain/commerce/models";
import type {
  CartRepository,
  InventoryRepository,
  QuoteRepository,
  OrderRepository,
  CommerceFactsRepository,
} from "@/lib/ports/repositories/commerce-repositories";
import type { TransactionPort } from "@/lib/ports/transaction";

export type CommerceRuntime = {
  cartId(userid: string, source: CartSource): string;
  hash(value: string): string;
  id(): string;
  token(): string;
  now(): number;
};
export type CommerceDependencies = {
  transactions: TransactionPort;
  carts: CartRepository;
  inventory: InventoryRepository;
  quotes: QuoteRepository;
  orders: OrderRepository;
  facts: CommerceFactsRepository;
  runtime: CommerceRuntime;
};
