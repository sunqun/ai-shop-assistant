import { vi } from "vitest";
import type { CommerceDependencies } from "@/lib/ports/commerce";
import type { TransactionContext, TransactionPort } from "@/lib/ports/transaction";
import type {
  CartRecord,
  CartItem,
  QuoteRecord,
  Reservation,
  CommerceProduct,
} from "@/lib/domain/commerce/models";
import type { PaymentLinkRepository } from "@/lib/ports/repositories/payment-link-repository";
import { PRICING_RULE_VERSION } from "@/lib/domain/pricing/calculate-best-quote";

export const userid = "00000000-0000-4000-8000-000000000001";
export const taskId = "00000000-0000-4000-8000-000000000002";

export function commerceFixture() {
  const tx = {} as TransactionContext;
  const now = Date.parse("2026-11-29T00:00:00Z");
  const future = new Date(now + 60_000).toISOString();
  const cart: CartRecord = {
    cartId: "cart",
    userid,
    source: "WEB",
    cartVersion: 1,
    expiresAt: future,
  };
  const items: CartItem[] = [
    {
      skuId: "sku",
      productId: "product",
      requestedQuantity: 1,
      allocatedQuantity: 1,
      unavailableQuantity: 0,
    },
  ];
  const reservations: Reservation[] = [
    { cartId: "cart", skuId: "sku", quantity: 1, status: "ACTIVE", expiresAt: future },
  ];
  const products = new Map<string, CommerceProduct>([
    ["product", { id: "product", name: "商品", price: 1000, stock: 9, currency: "TWD" }],
  ]);
  const quote: QuoteRecord = {
    quoteId: "quote",
    cartId: "cart",
    cartVersion: 1,
    subtotalMinor: 100000,
    discountMinor: 10000,
    shippingMinor: 0,
    totalMinor: 90000,
    promotion: "A+B",
    ruleVersion: PRICING_RULE_VERSION,
    expiresAt: future,
    consumedAt: null,
    selectedSkuIds: null,
    shoppingTaskId: null,
  };
  let id = 0;
  const commit = vi.fn();
  const rollback = vi.fn();
  const transactions: TransactionPort = {
    async run(work) {
      try {
        const result = await work(tx);
        commit();
        return result;
      } catch (error) {
        rollback();
        throw error;
      }
    },
    read: (work) => work(tx),
  };
  vi.spyOn(transactions, "run");
  vi.spyOn(transactions, "read");
  const deps = {
    transactions,
    runtime: {
      cartId: vi.fn(() => "cart"),
      hash: vi.fn((value: string) => value),
      id: vi.fn(() => "id-" + ++id),
      token: vi.fn(() => "t".repeat(43)),
      now: () => now,
    },
    carts: {
      ensure: vi.fn<CommerceDependencies["carts"]["ensure"]>().mockResolvedValue(undefined),
      get: vi.fn<CommerceDependencies["carts"]["get"]>().mockImplementation(async () => cart),
      lock: vi.fn<CommerceDependencies["carts"]["lock"]>().mockImplementation(async () => cart),
      items: vi.fn<CommerceDependencies["carts"]["items"]>().mockImplementation(async () => items),
      mutation: vi.fn<CommerceDependencies["carts"]["mutation"]>().mockResolvedValue(null),
      saveMutation: vi
        .fn<CommerceDependencies["carts"]["saveMutation"]>()
        .mockResolvedValue(undefined),
      replaceItems: vi
        .fn<CommerceDependencies["carts"]["replaceItems"]>()
        .mockResolvedValue(undefined),
      update: vi
        .fn<CommerceDependencies["carts"]["update"]>()
        .mockImplementation(async (_tx, _id, version, expiresAt) => {
          cart.cartVersion = version;
          cart.expiresAt = expiresAt;
        }),
      removeItems: vi
        .fn<CommerceDependencies["carts"]["removeItems"]>()
        .mockResolvedValue(undefined),
      incrementVersion: vi
        .fn<CommerceDependencies["carts"]["incrementVersion"]>()
        .mockResolvedValue(undefined),
    },
    inventory: {
      expired: vi.fn<CommerceDependencies["inventory"]["expired"]>().mockResolvedValue([]),
      cartReservations: vi
        .fn<CommerceDependencies["inventory"]["cartReservations"]>()
        .mockResolvedValue([]),
      lockSkus: vi
        .fn<CommerceDependencies["inventory"]["lockSkus"]>()
        .mockResolvedValue([{ skuId: "sku", onHand: 10, reserved: 1 }]),
      lockReservations: vi
        .fn<CommerceDependencies["inventory"]["lockReservations"]>()
        .mockImplementation(async () => reservations),
      adjust: vi.fn<CommerceDependencies["inventory"]["adjust"]>().mockResolvedValue(true),
      setStatus: vi.fn<CommerceDependencies["inventory"]["setStatus"]>().mockResolvedValue(true),
      reserve: vi.fn<CommerceDependencies["inventory"]["reserve"]>().mockResolvedValue(undefined),
      event: vi.fn<CommerceDependencies["inventory"]["event"]>().mockResolvedValue(undefined),
    },
    quotes: {
      lock: vi.fn<CommerceDependencies["quotes"]["lock"]>().mockImplementation(async () => quote),
      insert: vi
        .fn<CommerceDependencies["quotes"]["insert"]>()
        .mockImplementation(async (_tx, value) => {
          Object.assign(quote, value);
        }),
      consume: vi.fn<CommerceDependencies["quotes"]["consume"]>().mockResolvedValue(true),
    },
    orders: {
      find: vi.fn<CommerceDependencies["orders"]["find"]>().mockResolvedValue(null),
      orderIds: vi
        .fn<CommerceDependencies["orders"]["orderIds"]>()
        .mockResolvedValue([{ orderId: "old-order" }]),
      insert: vi.fn<CommerceDependencies["orders"]["insert"]>().mockResolvedValue(undefined),
      list: vi.fn<CommerceDependencies["orders"]["list"]>().mockResolvedValue([]),
    },
    facts: {
      lockUser: vi
        .fn<CommerceDependencies["facts"]["lockUser"]>()
        .mockResolvedValue({ authorized: true }),
      consumedPromotions: vi
        .fn<CommerceDependencies["facts"]["consumedPromotions"]>()
        .mockResolvedValue([]),
      ownsTask: vi.fn<CommerceDependencies["facts"]["ownsTask"]>().mockResolvedValue(false),
      products: vi
        .fn<CommerceDependencies["facts"]["products"]>()
        .mockImplementation(async () => products),
    },
  } satisfies CommerceDependencies;
  const links = {
    byId: vi.fn<PaymentLinkRepository["byId"]>().mockResolvedValue(null),
    byToken: vi.fn<PaymentLinkRepository["byToken"]>().mockResolvedValue(null),
    list: vi.fn<PaymentLinkRepository["list"]>().mockResolvedValue([]),
    insert: vi.fn<PaymentLinkRepository["insert"]>().mockResolvedValue(undefined),
    remove: vi.fn<PaymentLinkRepository["remove"]>().mockResolvedValue(true),
    receipt: vi.fn<PaymentLinkRepository["receipt"]>().mockResolvedValue(null),
    saveReceipt: vi.fn<PaymentLinkRepository["saveReceipt"]>().mockResolvedValue(undefined),
  } satisfies PaymentLinkRepository;
  return {
    deps,
    links,
    cart,
    items,
    quote,
    reservations,
    products,
    tx,
    now,
    future,
    commit,
    rollback,
  };
}
