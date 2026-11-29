// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { createCartUseCases } from "@/lib/application/cart/use-cases";
import { createOrderSubmissionUseCases } from "@/lib/application/orders/use-cases";
import { createQuoteUseCases } from "@/lib/application/quotes/use-cases";
import { commerceFixture, userid } from "./commerce-fixture";

let fixture: ReturnType<typeof commerceFixture>;
beforeEach(() => {
  fixture = commerceFixture();
});
const orderInput = { userid, cartVersion: 1, quoteId: "quote", idempotencyKey: "key" };
const cartInput = {
  userid,
  source: "WEB" as const,
  items: [{ id: "sku", quantity: 1 }],
  idempotencyKey: "key",
};

describe("交易用例前置条件与副作用", () => {
  it("购物车对账保留 24 小时预留和规范化后的幂等绑定", async () => {
    const { deps, tx, now } = fixture;
    const result = await createCartUseCases(deps).reconcile({
      ...cartInput,
      items: [
        { id: "sku", quantity: 1 },
        { id: "sku", quantity: 2 },
      ],
    });
    expect(result.allocations).toEqual([
      { skuId: "sku", quantity: 3, allocatedQuantity: 3, unavailableQuantity: 0 },
    ]);
    expect(result.expiresAt).toBe(new Date(now + 24 * 60 * 60 * 1000).toISOString());
    expect(deps.runtime.hash).toHaveBeenCalledWith(
      JSON.stringify({ source: "WEB", lines: [{ skuId: "sku", quantity: 3 }] })
    );
    expect(deps.carts.saveMutation).toHaveBeenCalledWith(
      tx,
      "cart",
      "key",
      expect.any(String),
      result
    );
  });
  it("购物车同键回放不再分配库存或修改版本", async () => {
    const { deps } = fixture;
    const result = await createCartUseCases(deps).reconcile(cartInput);
    const hash = deps.runtime.hash.mock.results[0].value;
    deps.carts.mutation.mockResolvedValue({ payloadHash: hash, response: result });
    expect(await createCartUseCases(deps).reconcile(cartInput)).toEqual(result);
    expect(deps.carts.update).toHaveBeenCalledOnce();
    expect(deps.inventory.reserve).toHaveBeenCalledOnce();
  });
  it("购物车相同键不同请求拒绝且无库存副作用", async () => {
    fixture.deps.carts.mutation.mockResolvedValue({
      payloadHash: "different",
      response: {} as never,
    });
    await expect(createCartUseCases(fixture.deps).reconcile(cartInput)).rejects.toMatchObject({
      code: "IDEMPOTENCY_KEY_REUSED",
    });
    expect(fixture.deps.inventory.adjust).not.toHaveBeenCalled();
  });
  it("过期预留先释放，重新分配后保存真实缺货数量", async () => {
    fixture.reservations[0].expiresAt = new Date(fixture.now - 1).toISOString();
    fixture.deps.inventory.expired.mockResolvedValue(fixture.reservations);
    fixture.deps.inventory.lockSkus.mockResolvedValue([{ skuId: "sku", onHand: 2, reserved: 1 }]);
    const result = await createCartUseCases(fixture.deps).reconcile({
      ...cartInput,
      items: [{ id: "sku", quantity: 3 }],
    });
    expect(result).toMatchObject({
      split: true,
      fullyOutOfStock: false,
      allocations: [{ skuId: "sku", quantity: 3, allocatedQuantity: 2, unavailableQuantity: 1 }],
    });
    expect(fixture.deps.inventory.setStatus).toHaveBeenCalledWith(
      fixture.tx,
      "cart",
      "sku",
      "EXPIRED"
    );
  });
  it("不存在的购物车只读查询返回空视图，不开启事务", async () => {
    fixture.deps.carts.get.mockResolvedValue(null);
    expect(await createCartUseCases(fixture.deps).getUserCart(userid, "WEB")).toEqual({
      cartId: "cart",
      source: "WEB",
      cartVersion: 0,
      expiresAt: null,
      items: [],
    });
    expect(fixture.deps.transactions.run).not.toHaveBeenCalled();
  });
  it("未登录不能下单", async () => {
    fixture.deps.facts.lockUser.mockResolvedValue(null);
    await expect(
      createOrderSubmissionUseCases(fixture.deps).submitWebOrder(orderInput)
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(fixture.deps.orders.insert).not.toHaveBeenCalled();
  });
  it("未授权不能下单", async () => {
    fixture.deps.facts.lockUser.mockResolvedValue({ authorized: false });
    await expect(
      createOrderSubmissionUseCases(fixture.deps).submitWebOrder(orderInput)
    ).rejects.toMatchObject({ code: "AUTHORIZATION_REQUIRED" });
    expect(fixture.deps.inventory.adjust).not.toHaveBeenCalled();
  });
  it("不能访问其他用户的购物车", async () => {
    fixture.cart.userid = "another-user";
    await expect(
      createQuoteUseCases(fixture.deps).quote({ userid, cartVersion: 1 })
    ).rejects.toMatchObject({ code: "CART_NOT_FOUND" });
    await expect(
      createOrderSubmissionUseCases(fixture.deps).submitWebOrder(orderInput)
    ).rejects.toMatchObject({ code: "CART_SOURCE_MISMATCH" });
    expect(fixture.deps.inventory.adjust).not.toHaveBeenCalled();
  });
  it("旧版本和过期预留拒绝下单", async () => {
    const useCases = createOrderSubmissionUseCases(fixture.deps);
    await expect(useCases.submitWebOrder({ ...orderInput, cartVersion: 0 })).rejects.toMatchObject({
      code: "CART_CHANGED",
    });
    fixture.reservations[0].expiresAt = new Date(fixture.now).toISOString();
    await expect(useCases.submitWebOrder(orderInput)).rejects.toMatchObject({
      code: "CART_RESERVATION_EXPIRED",
    });
    expect(fixture.deps.orders.insert).not.toHaveBeenCalled();
  });
  it("已核销报价拒绝下单", async () => {
    fixture.quote.consumedAt = fixture.future;
    await expect(
      createOrderSubmissionUseCases(fixture.deps).submitWebOrder(orderInput)
    ).rejects.toMatchObject({ code: "QUOTE_ALREADY_USED" });
    expect(fixture.deps.inventory.adjust).not.toHaveBeenCalled();
  });
  it("同键更换报价被拒绝", async () => {
    fixture.deps.orders.find.mockResolvedValue({
      orderGroupId: "existing",
      cartId: "cart",
      cartVersion: 1,
      quoteId: "other",
      source: "WEB",
      response: null,
    });
    await expect(
      createOrderSubmissionUseCases(fixture.deps).submitWebOrder(orderInput)
    ).rejects.toMatchObject({ code: "IDEMPOTENCY_KEY_REUSED" });
    expect(fixture.deps.inventory.adjust).not.toHaveBeenCalled();
  });
  it("库存写入冲突拒绝建单，核销冲突回滚整个事务", async () => {
    fixture.deps.inventory.adjust.mockResolvedValueOnce(false);
    await expect(
      createOrderSubmissionUseCases(fixture.deps).submitWebOrder(orderInput)
    ).rejects.toMatchObject({ code: "OUT_OF_STOCK" });
    expect(fixture.deps.orders.insert).not.toHaveBeenCalled();
    fixture.deps.quotes.consume.mockResolvedValue(false);
    await expect(
      createOrderSubmissionUseCases(fixture.deps).submitWebOrder(orderInput)
    ).rejects.toMatchObject({ code: "QUOTE_ALREADY_USED" });
    expect(fixture.commit).not.toHaveBeenCalled();
    expect(fixture.rollback).toHaveBeenCalledTimes(2);
  });
});
