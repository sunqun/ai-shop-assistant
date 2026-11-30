import type { PaymentLinkRecord, PaymentLinkReceipt } from "@/lib/application/payment-links/types";
import type { TransactionContext } from "@/lib/ports/transaction";

export interface PaymentLinkRepository {
  byId(tx: TransactionContext, linkId: string): Promise<PaymentLinkRecord | null>;
  byToken(
    tx: TransactionContext,
    tokenHash: string,
    lock?: boolean
  ): Promise<PaymentLinkRecord | null>;
  list(tx: TransactionContext, userid: string): Promise<PaymentLinkRecord[]>;
  insert(
    tx: TransactionContext,
    record: {
      linkId: string;
      token: string;
      tokenHash: string;
      userid: string;
      cartToken: string;
      productId: string;
      quantity: number;
    }
  ): Promise<void>;
  remove(tx: TransactionContext, userid: string, linkId: string): Promise<boolean>;
  receipt(
    tx: TransactionContext,
    userid: string,
    orderKey: string
  ): Promise<PaymentLinkReceipt | null>;
  saveReceipt(tx: TransactionContext, groupId: string, receipt: PaymentLinkReceipt): Promise<void>;
}
