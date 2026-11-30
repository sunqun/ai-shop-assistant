// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { createOrderQueryUseCases } from "@/lib/application/orders/query-use-cases";
import { createOrderSubmissionUseCases } from "@/lib/application/orders/use-cases";
import type { OrderHistoryRecord } from "@/lib/domain/commerce/models";
import { commerceFixture, userid, taskId } from "./commerce-fixture";
let fixture: ReturnType<typeof commerceFixture>;
let history: OrderHistoryRecord;
beforeEach(() => {
  fixture = commerceFixture();
  history = {
    orderGroupId: "group",
    source: "WEB",
    userid,
    idempotencyKey: "key",
    quoteTaskId: null,
    taskOwnerId: null,
    promotion: "B",
    createdAt: "2026-11-20T00:00:00Z",
    subtotalMinor: 10000,
    discountMinor: 0,
    shippingMinor: 10000,
    totalMinor: 20000,
    items: [{ skuId: "sku", productName: "下单时的耳机A", quantity: 1, unitPriceMinor: 10000 }],
  };
  fixture.deps.orders.list.mockImplementation(async () => [history]);
});
describe("订单历史快照与来源", () => {
  it("读取订单快照，不依赖当前商品名称", async () => {
    expect(
      (await createOrderQueryUseCases(fixture.deps).listUserOrders(userid))[0].items[0].productName
    ).toBe("下单时的耳机A");
    expect(fixture.deps.facts.products).not.toHaveBeenCalled();
    expect(fixture.deps.orders.list).toHaveBeenCalledWith(fixture.tx, userid);
    expect(fixture.deps.transactions.run).not.toHaveBeenCalled();
  });
  it("旧订单没有历史名称时明确标记", async () => {
    history.items[0].productName = null;
    expect(
      (await createOrderQueryUseCases(fixture.deps).listUserOrders(userid))[0].items[0].productName
    ).toBe("[历史商品名称未记录] sku");
  });
  it.each([
    ["AI", taskId, userid, "shopping:" + taskId + ":order", taskId],
    ["AI", taskId, "another-user", "shopping:" + taskId + ":order", null],
    ["AI", taskId, userid, "independent-key", null],
    ["WEB", taskId, userid, "shopping:" + taskId + ":order", null],
    ["AI", null, null, "key", null],
  ] as const)(
    "订单任务来源依赖用户、报价绑定与幂等绑定 %s/%s/%s/%s",
    async (source, quoteTaskId, taskOwnerId, idempotencyKey, expected) => {
      Object.assign(history, { source, quoteTaskId, taskOwnerId, idempotencyKey });
      expect(
        (await createOrderQueryUseCases(fixture.deps).listUserOrders(userid))[0].shoppingTaskId
      ).toBe(expected);
    }
  );
  it("单笔查询保留用户范围，缺失返回 null", async () => {
    fixture.deps.orders.list.mockResolvedValue([]);
    expect(await createOrderQueryUseCases(fixture.deps).getUserOrder(userid, "missing")).toBeNull();
    expect(fixture.deps.orders.list).toHaveBeenCalledWith(fixture.tx, userid, "missing");
  });
  it.each(["WEB", "AI"] as const)("%s 建单保存数量、单价及名称快照", async (source) => {
    fixture.cart.source = source;
    fixture.items[0].allocatedQuantity = 3;
    fixture.reservations[0].quantity = 3;
    fixture.deps.inventory.lockSkus.mockResolvedValue([{ skuId: "sku", onHand: 10, reserved: 3 }]);
    fixture.products.get("product")!.name = "创建时原名";
    fixture.products.get("product")!.price = 100;
    Object.assign(fixture.quote, {
      subtotalMinor: 30000,
      totalMinor: 40000,
      promotion: "B",
      discountMinor: 0,
      shippingMinor: 10000,
    });
    const useCases = createOrderSubmissionUseCases(fixture.deps);
    await (source === "WEB" ? useCases.submitWebOrder : useCases.submitAiOrder)({
      userid,
      cartVersion: 1,
      quoteId: "quote",
      idempotencyKey: "key",
    });
    expect(fixture.deps.orders.insert.mock.calls[0][1].items).toEqual([
      { skuId: "sku", quantity: 3, unitPriceMinor: 10000, productName: "创建时原名" },
    ]);
    expect(fixture.commit).toHaveBeenCalledOnce();
    expect(fixture.rollback).not.toHaveBeenCalled();
  });
});
