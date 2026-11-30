import type { PaymentLinkRepository } from "@/lib/ports/repositories/payment-link-repository";
import type { CommerceDependencies } from "@/lib/ports/commerce";
import type { TransactionContext } from "@/lib/ports/transaction";
import type {
  CreatePaymentLinkInput,
  SubmitPaymentLinkInput,
  PaymentLinkOrderResult,
  PaymentLinkView,
  PaymentLinkRecord,
} from "./types";
import { PaymentLinkError } from "@/lib/domain/payment-links/errors";
import {
  assertLinkId,
  assertLinkToken,
  assertLinkRequest,
  assertLinkOrder,
  assertLinkBinding,
} from "@/lib/domain/payment-links/rules";
import { reconcileCartInTransaction } from "@/lib/application/cart/use-cases";
import { quoteCartInTransaction } from "@/lib/application/quotes/use-cases";
import { submitOrderInTransaction } from "@/lib/application/orders/use-cases";

export function createPaymentLinkUseCases(
  deps: CommerceDependencies,
  links: PaymentLinkRepository
) {
  async function view(tx: TransactionContext, row: PaymentLinkRecord): Promise<PaymentLinkView> {
    const product = (await deps.facts.products(tx, [row.productId])).get(row.productId);
    if (!product) throw new PaymentLinkError("PRODUCT_NOT_FOUND");
    return {
      linkId: row.linkId,
      token: row.token,
      urlToken: row.token,
      username: row.username,
      product,
      quantity: row.quantity,
      createdAt: row.createdAt,
    };
  }

  return {
    async create(input: CreatePaymentLinkInput): Promise<PaymentLinkView> {
      assertLinkRequest(input);
      return deps.transactions.run(async (tx) => {
        if (!(await deps.facts.lockUser(tx, input.userid)))
          throw new PaymentLinkError("UNAUTHENTICATED");
        const linkId = input.linkId ?? deps.runtime.id();
        const existing = await links.byId(tx, linkId);
        if (existing) {
          assertLinkBinding(existing, input);
          return view(tx, existing);
        }
        if (!(await deps.facts.products(tx, [input.productId])).has(input.productId))
          throw new PaymentLinkError("PRODUCT_NOT_FOUND");
        const token = deps.runtime.token();
        await links.insert(tx, {
          linkId,
          token,
          tokenHash: deps.runtime.hash(token),
          userid: input.userid,
          cartToken: deps.runtime.token(),
          productId: input.productId,
          quantity: input.quantity,
        });
        const row = await links.byId(tx, linkId);
        if (!row) throw new PaymentLinkError("PAYMENT_LINK_UNAVAILABLE");
        assertLinkBinding(row, input);
        return view(tx, row);
      });
    },
    list: (userid: string): Promise<PaymentLinkView[]> =>
      deps.transactions.read(async (tx) => {
        const result: PaymentLinkView[] = [];
        for (const row of await links.list(tx, userid)) {
          try {
            result.push(await view(tx, row));
          } catch (error) {
            if (!(error instanceof PaymentLinkError && error.code === "PRODUCT_NOT_FOUND"))
              throw error;
          }
        }
        return result;
      }),
    async delete(userid: string, linkId: string): Promise<void> {
      assertLinkId(linkId);
      await deps.transactions.run(async (tx) => {
        if (!(await deps.facts.lockUser(tx, userid))) throw new PaymentLinkError("UNAUTHENTICATED");
        if (!(await links.remove(tx, userid, linkId)))
          throw new PaymentLinkError("PAYMENT_LINK_NOT_FOUND");
      });
    },
    async get(token: string) {
      assertLinkToken(token);
      return deps.transactions.read(async (tx) => {
        const row = await links.byToken(tx, deps.runtime.hash(token));
        if (!row || row.deletedAt) throw new PaymentLinkError("PAYMENT_LINK_NOT_FOUND");
        return { view: await view(tx, row), ownerId: row.userid, cartToken: row.cartToken };
      });
    },
    async submitOrder(input: SubmitPaymentLinkInput): Promise<PaymentLinkOrderResult> {
      assertLinkOrder(input);
      assertLinkToken(input.token);
      const tokenHash = deps.runtime.hash(input.token);
      const owner = await deps.transactions.read((tx) => links.byToken(tx, tokenHash));
      if (!owner) throw new PaymentLinkError("PAYMENT_LINK_NOT_FOUND");
      return deps.transactions.run(async (tx) => {
        if (!(await deps.facts.lockUser(tx, owner.userid)))
          throw new PaymentLinkError("UNAUTHENTICATED");
        const row = await links.byToken(tx, tokenHash, true);
        if (!row || row.userid !== owner.userid)
          throw new PaymentLinkError("PAYMENT_LINK_NOT_FOUND");
        // Preserve existing keys; long keys use a separate namespace within VARCHAR(128).
        const binding =
          input.idempotencyKey.length <= 113
            ? "-" + input.idempotencyKey
            : "~" + deps.runtime.hash(input.idempotencyKey);
        const orderKey = "link-order" + binding;
        const receipt = await links.receipt(tx, row.userid, orderKey);
        if (receipt) {
          if (receipt.linkId !== row.linkId || receipt.idempotencyKey !== input.idempotencyKey)
            throw new PaymentLinkError("INVALID_PAYMENT_LINK_ORDER");
          return receipt.result;
        }
        if (row.deletedAt) throw new PaymentLinkError("PAYMENT_LINK_NOT_FOUND");
        // Legacy partial submissions have no complete receipt. Never create a second order.
        if (await deps.orders.find(tx, row.userid, orderKey))
          throw new PaymentLinkError("PAYMENT_LINK_UNAVAILABLE");
        const link = await view(tx, row);
        const cart = await reconcileCartInTransaction(deps, tx, {
          userid: row.userid,
          items: [{ id: row.productId, quantity: row.quantity }],
          idempotencyKey: "link-reconcile" + binding,
          source: "AI",
        });
        if (cart.fullyOutOfStock || !cart.allocations.some((item) => item.allocatedQuantity > 0))
          throw new PaymentLinkError("OUT_OF_STOCK");
        const quote = await quoteCartInTransaction(deps, tx, {
          userid: row.userid,
          cartVersion: cart.cartVersion,
          expectedSource: "AI",
        });
        const order = await submitOrderInTransaction(
          deps,
          tx,
          {
            userid: row.userid,
            cartVersion: cart.cartVersion,
            quoteId: quote.quote.quoteId,
            idempotencyKey: orderKey,
          },
          "AI"
        );
        const result = { link, quote, order };
        await links.saveReceipt(tx, order.orderGroupId, {
          linkId: row.linkId,
          idempotencyKey: input.idempotencyKey,
          result,
        });
        if (!(await links.remove(tx, row.userid, row.linkId)))
          throw new PaymentLinkError("PAYMENT_LINK_NOT_FOUND");
        return result;
      });
    },
  };
}
