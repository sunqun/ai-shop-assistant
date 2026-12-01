import type { FlashSaleReservation } from "@/lib/domain/flash-sale/types";
import type { TransactionContext } from "@/lib/ports/transaction";

export interface FlashSaleRepository {
  get(tx: TransactionContext, userid: string, id: string, lock?: boolean): Promise<FlashSaleReservation | null>;
  byRequest(tx: TransactionContext, userid: string, key: string): Promise<FlashSaleReservation | null>;
  active(tx: TransactionContext, userid: string): Promise<FlashSaleReservation | null>;
  list(tx: TransactionContext, userid: string): Promise<FlashSaleReservation[]>;
  insert(tx: TransactionContext, row: FlashSaleReservation): Promise<void>;
  save(tx: TransactionContext, row: FlashSaleReservation): Promise<void>;
  due(tx: TransactionContext, now: string, staleBefore: string, limit: number): Promise<FlashSaleReservation[]>;
  sku(tx: TransactionContext, productId: string): Promise<string | null>;
  purchases(tx: TransactionContext, productId: string): Promise<Array<{ userid: string }>>;
  purchase(tx: TransactionContext, row: FlashSaleReservation, orderGroupId: string, slot: number): Promise<void>;
}
