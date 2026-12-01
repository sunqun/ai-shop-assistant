import type { CommerceDependencies } from "@/lib/ports/commerce";
import type { FlashSaleRepository } from "@/lib/ports/repositories/flash-sale-repository";
import type { ShoppingTaskRepository } from "@/lib/ports/repositories/shopping-task-repository";
import type { FlashSalePrice, FlashSaleReservation, FlashSaleSettlement } from "@/lib/domain/flash-sale/types";
import type { QuoteResult } from "@/lib/application/quotes/types";
import type { TransactionContext } from "@/lib/ports/transaction";
import { AppError } from "@/lib/errors";
import { FLASH_SALE_PRODUCT_ID, FLASH_SALE_PRICE_MINOR, FlashSaleError,
  flashSaleExecutionAt, flashSalePriceMatches, assertFlashSaleDue, flashSalePurchaseSlot,
  claimFlashSale, cancelFlashSale, finishFlashSale, failFlashSale,
} from "@/lib/domain/flash-sale/rules";
import { cartExpiry } from "@/lib/domain/commerce/cart-rules";
import { toMinor } from "@/lib/common/money";
import { quoteCartInTransaction } from "@/lib/application/quotes/use-cases";
import { submitOrderInTransaction } from "@/lib/application/orders/use-cases";

function priceSnapshot(result: QuoteResult): FlashSalePrice {
  const { subtotalMinor, discountMinor, shippingMinor, totalDueMinor, ruleVersion, promotion } = result.quote;
  return { subtotalMinor, discountMinor, shippingMinor, totalDueMinor, ruleVersion, promotion };
}

export function createFlashSaleUseCases(
  deps: CommerceDependencies, reservations: FlashSaleRepository, tasks: ShoppingTaskRepository,
) {
  const settlementFor = (row: FlashSaleReservation): FlashSaleSettlement => ({
    userid: row.userid, cartId: deps.runtime.hash(`flash-sale:${row.reservationId}`),
    shoppingTaskId: row.shoppingTaskId, executeAt: row.executeAt,
  });

  async function authorized(tx: TransactionContext, userid: string) {
    const user = await deps.facts.lockUser(tx, userid);
    if (!user) throw new FlashSaleError("UNAUTHENTICATED", "请先登录。");
    if (!user.authorized) throw new FlashSaleError("AUTHORIZATION_REQUIRED", "请先在商城完成 AI 下单授权。");
  }

  async function get(tx: TransactionContext, userid: string, id: string, lock = false) {
    const row = await reservations.get(tx, userid, id, lock);
    if (!row) throw new FlashSaleError("FLASH_SALE_NOT_FOUND", "抢购预约不存在。");
    return row;
  }

  async function create(input: { userid: string; query: string; idempotencyKey: string }) {
    return deps.transactions.run(async (tx) => {
      await authorized(tx, input.userid);
      const existing = await reservations.byRequest(tx, input.userid, input.idempotencyKey);
      if (existing) {
        const task = await tasks.get(tx, input.userid, existing.shoppingTaskId);
        if (task?.query !== input.query) throw new FlashSaleError("IDEMPOTENCY_KEY_REUSED", "同一请求标识不能用于不同请求。");
        return existing;
      }
      const active = await reservations.active(tx, input.userid);
      if (active) throw new FlashSaleError(
        active.status === "ordered" ? "FLASH_SALE_LIMIT_REACHED" : "FLASH_SALE_ALREADY_RESERVED",
        active.status === "ordered" ? "当前账号已经购买过福袋。" : "已有福袋预约，请查看原预约卡片。",
      );
      const product = (await deps.facts.products(tx, [FLASH_SALE_PRODUCT_ID])).get(FLASH_SALE_PRODUCT_ID);
      const skuId = await reservations.sku(tx, FLASH_SALE_PRODUCT_ID);
      if (!product || !skuId) throw new FlashSaleError("PRODUCT_NOT_FOUND", "福袋尚未配置，请稍后预约。");
      if (toMinor(product.price) !== FLASH_SALE_PRICE_MINOR || product.currency !== "TWD")
        throw new FlashSaleError("FLASH_SALE_UNAVAILABLE", "福袋活动价格配置不符，暂不能预约。");
      if (product.stock < 1) throw new FlashSaleError("OUT_OF_STOCK", "福袋已售罄。");
      const now = deps.runtime.now();
      const reservationId = deps.runtime.id();
      const shoppingTaskId = deps.runtime.id();
      const task = {
        taskId: shoppingTaskId, userid: input.userid, query: input.query, phase: "flash_sale" as const,
        revision: 1, data: {}, commitAfter: null, operationToken: null, operationStartedAt: null, activeUser: null,
      };
      if (!(await tasks.insert(tx, task, input.idempotencyKey)))
        throw new FlashSaleError("IDEMPOTENCY_KEY_REUSED", "同一请求标识不能用于不同购物需求。");
      const settlement: FlashSaleSettlement = {
        userid: input.userid, shoppingTaskId, cartId: deps.runtime.hash(`flash-sale:${reservationId}`),
        executeAt: flashSaleExecutionAt(now),
      };
      await deps.carts.ensure(tx, settlement.cartId, input.userid, "AI");
      await deps.carts.lock(tx, settlement.cartId);
      await deps.carts.replaceItems(tx, settlement.cartId, [{ skuId, quantity: 1, allocatedQuantity: 1, unavailableQuantity: 0 }]);
      await deps.carts.update(tx, settlement.cartId, 1, cartExpiry(now));
      const quote = await quoteCartInTransaction(deps, tx, {
        userid: input.userid, cartVersion: 1, expectedSource: "AI", shoppingTaskId,
      }, settlement);
      const row: FlashSaleReservation = {
        reservationId, shoppingTaskId, userid: input.userid, requestKey: input.idempotencyKey,
        productId: product.id, productName: product.name,
        executeAt: flashSaleExecutionAt(deps.runtime.now()), status: "scheduled", price: priceSnapshot(quote),
        operationToken: null, operationStartedAt: null, orderGroupId: null, errorCode: null, revision: 1,
      };
      task.data = { quote };
      await tasks.save(tx, task);
      await reservations.insert(tx, row);
      return row;
    });
  }

  async function cancel(userid: string, id: string) {
    return deps.transactions.run(async (tx) => {
      if (!(await deps.facts.lockUser(tx, userid))) throw new FlashSaleError("UNAUTHENTICATED", "请先登录。");
      const row = await get(tx, userid, id, true);
      if (row.status !== "canceled") {
        cancelFlashSale(row);
        await reservations.save(tx, row);
      }
      return row;
    });
  }

  async function claim() {
    return deps.transactions.run(async (tx) => {
      const now = deps.runtime.now();
      const rows = await reservations.due(tx, new Date(now).toISOString(), new Date(now - 120_000).toISOString(), 8);
      for (const row of rows) {
        claimFlashSale(row, now, deps.runtime.id());
        await reservations.save(tx, row);
      }
      return rows;
    });
  }

  async function execute(claimed: FlashSaleReservation) {
    try {
      await deps.transactions.run(async (tx) => {
        // Match ordinary order lock order: user -> reservation -> cart -> SKU -> quote/product.
        await authorized(tx, claimed.userid);
        const row = await get(tx, claimed.userid, claimed.reservationId, true);
        if (row.status !== "processing" || row.operationToken !== claimed.operationToken) return;
        assertFlashSaleDue(row, deps.runtime.now());
        const settlement = settlementFor(row);
        const task = await tasks.get(tx, row.userid, row.shoppingTaskId);
        if (!task || task.phase !== "flash_sale") throw new AppError("FORBIDDEN", "预约任务绑定无效。");
        const cart = await deps.carts.lock(tx, settlement.cartId);
        if (!cart || cart.userid !== row.userid) throw new AppError("FORBIDDEN", "预约结算绑定无效。");
        const items = await deps.carts.items(tx, settlement.cartId);
        await deps.inventory.lockSkus(tx, items.map((item) => item.skuId));
        const purchases = await reservations.purchases(tx, row.productId);
        const saleSlot = flashSalePurchaseSlot(purchases, row.userid);
        const quote = await quoteCartInTransaction(deps, tx, {
          userid: row.userid, cartVersion: cart.cartVersion, expectedSource: "AI", shoppingTaskId: row.shoppingTaskId,
        }, settlement);
        if (!flashSalePriceMatches(row.price, priceSnapshot(quote)))
          throw new AppError("FLASH_SALE_PRICE_CHANGED", "金额或优惠发生变化，已放弃购买。");
        const order = await submitOrderInTransaction(deps, tx, {
          userid: row.userid, cartVersion: cart.cartVersion, quoteId: quote.quote.quoteId,
          idempotencyKey: `shopping:${row.shoppingTaskId}:order`,
        }, "AI", settlement);
        await reservations.purchase(tx, row, order.orderGroupId, saleSlot);
        finishFlashSale(row, order.orderGroupId);
        task.data = { ...task.data, quote, order };
        task.revision++;
        await tasks.save(tx, task);
        await reservations.save(tx, row);
      });
    } catch (error) {
      // Unknown errors may include a lost commit response. Leave the original reservation
      // recoverable; its order and terminal state commit atomically above.
      if (!(error instanceof AppError)) throw error;
      await deps.transactions.run(async (tx) => {
        await deps.facts.lockUser(tx, claimed.userid);
        const row = await get(tx, claimed.userid, claimed.reservationId, true);
        if (row.status !== "processing" || row.operationToken !== claimed.operationToken) return;
        failFlashSale(row, error.code);
        await reservations.save(tx, row);
      });
    }
  }

  return {
    create, cancel,
    list: (userid: string) => deps.transactions.read((tx) => reservations.list(tx, userid)),
    get: (userid: string, id: string) => deps.transactions.read((tx) => get(tx, userid, id)),
    async runDue() {
      const rows = await claim();
      const outcomes = await Promise.allSettled(rows.map(execute));
      const failed = outcomes.filter((outcome) => outcome.status === "rejected").length;
      return { claimed: rows.length, pendingRecovery: failed };
    },
  };
}
