import type {
  CartRecord,
  CartItem,
  CartSource,
  CommerceProduct,
  StockRecord,
  Reservation,
  QuoteRecord,
  OrderRecord,
  OrderSnapshot,
  OrderHistoryRecord,
} from "@/lib/domain/commerce/models";
import type { CartAllocation } from "@/lib/domain/inventory/allocation";
import type { ReconcileCartResult } from "@/lib/application/cart/types";
import type { TransactionContext } from "@/lib/ports/transaction";

export interface CartRepository {
  ensure(tx: TransactionContext, cartId: string, userid: string, source: CartSource): Promise<void>;
  get(tx: TransactionContext, cartId: string, userid: string): Promise<CartRecord | null>;
  lock(tx: TransactionContext, cartId: string): Promise<CartRecord | null>;
  items(tx: TransactionContext, cartId: string): Promise<CartItem[]>;
  mutation(
    tx: TransactionContext,
    cartId: string,
    key: string
  ): Promise<{ payloadHash: string; response: ReconcileCartResult } | null>;
  saveMutation(
    tx: TransactionContext,
    cartId: string,
    key: string,
    hash: string,
    response: ReconcileCartResult
  ): Promise<void>;
  replaceItems(tx: TransactionContext, cartId: string, items: CartAllocation[]): Promise<void>;
  update(tx: TransactionContext, cartId: string, version: number, expiresAt: string): Promise<void>;
  removeItems(tx: TransactionContext, cartId: string, skuIds: string[]): Promise<void>;
  incrementVersion(tx: TransactionContext, cartId: string): Promise<void>;
}
export interface InventoryRepository {
  expired(tx: TransactionContext, limit?: number): Promise<Reservation[]>;
  cartReservations(tx: TransactionContext, cartId: string): Promise<Reservation[]>;
  lockSkus(tx: TransactionContext, skuIds: string[]): Promise<StockRecord[]>;
  lockReservations(tx: TransactionContext, skuIds: string[]): Promise<Reservation[]>;
  adjust(
    tx: TransactionContext,
    skuId: string,
    onHandDelta: number,
    reservedDelta: number
  ): Promise<boolean>;
  setStatus(
    tx: TransactionContext,
    cartId: string,
    skuId: string,
    status: Reservation["status"]
  ): Promise<boolean>;
  reserve(
    tx: TransactionContext,
    cartId: string,
    skuId: string,
    quantity: number,
    expiresAt: string
  ): Promise<void>;
  event(
    tx: TransactionContext,
    input: {
      eventId: string;
      cartId: string;
      skuId: string;
      type: Exclude<Reservation["status"], "ACTIVE"> | "RESERVED";
      quantity: number;
      requestKey: string | null;
    }
  ): Promise<void>;
}
export interface QuoteRepository {
  lock(tx: TransactionContext, quoteId: string, cartId: string): Promise<QuoteRecord | null>;
  insert(tx: TransactionContext, quote: QuoteRecord): Promise<void>;
  consume(tx: TransactionContext, quoteId: string): Promise<boolean>;
}
export interface OrderRepository {
  find(tx: TransactionContext, userid: string, key: string): Promise<OrderRecord | null>;
  orderIds(tx: TransactionContext, groupId: string): Promise<Array<{ orderId: string }>>;
  insert(
    tx: TransactionContext,
    input: {
      userid: string;
      cartId: string;
      cartVersion: number;
      quoteId: string;
      idempotencyKey: string;
      response: OrderSnapshot;
      items: Array<{
        skuId: string;
        quantity: number;
        unitPriceMinor: number;
        productName: string;
      }>;
      auditId: string;
    }
  ): Promise<void>;
  list(tx: TransactionContext, userid: string, groupId?: string): Promise<OrderHistoryRecord[]>;
}
export interface CommerceFactsRepository {
  lockUser(tx: TransactionContext, userid: string): Promise<{ authorized: boolean } | null>;
  consumedPromotions(tx: TransactionContext, userid: string): Promise<string[]>;
  ownsTask(tx: TransactionContext, userid: string, taskId: string): Promise<boolean>;
  products(
    tx: TransactionContext,
    productIds: string[],
    lock?: boolean
  ): Promise<Map<string, CommerceProduct>>;
}
