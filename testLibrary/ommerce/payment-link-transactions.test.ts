// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { createPaymentLinkUseCases } from "@/lib/application/payment-links/use-cases";
import type { PaymentLinkRecord, PaymentLinkReceipt } from "@/lib/application/payment-links/types";
import { commerceFixture, userid, taskId } from "./commerce-fixture";

let fixture: ReturnType<typeof commerceFixture>;
let row: PaymentLinkRecord;
const input = { token: "t".repeat(43), paymentPassword: "fixture", idempotencyKey: "request" };
beforeEach(() => {
  fixture = commerceFixture();
  fixture.cart.source = "AI";
  fixture.items[0].productId = "sku";
  const product = fixture.products.get("product")!;
  fixture.products.clear();
  fixture.products.set("sku", { ...product, id: "sku" });
  row = {
    linkId: taskId,
    token: input.token,
    userid,
    cartToken: "cart-token",
    productId: "sku",
    quantity: 1,
    username: "fixture",
    createdAt: "2026-11-29T00:00:00Z",
    deletedAt: null,
  };
  fixture.links.byToken.mockImplementation(async () => row);
});

describe("短链提交与恢复", () => {
  it("购物车、报价、订单、回执及链接失效共享同一个事务", async () => {
    const { deps, links, tx, commit } = fixture;
    const result = await createPaymentLinkUseCases(deps, links).submitOrder(input);
    expect(result.quote.quote.promotion).toBe("A+B");
    expect(result.order.source).toBe("AI");
    expect(deps.transactions.run).toHaveBeenCalledOnce();
    expect(deps.facts.products.mock.calls.every(([context]) => context === tx)).toBe(true);
    expect(deps.carts.saveMutation.mock.calls[0][0]).toBe(tx);
    expect(deps.quotes.insert.mock.calls[0][0]).toBe(tx);
    expect(deps.orders.insert.mock.calls[0][0]).toBe(tx);
    expect(deps.quotes.consume).toHaveBeenCalledWith(tx, result.quote.quote.quoteId);
    expect(links.saveReceipt).toHaveBeenCalledWith(tx, result.order.orderGroupId, {
      linkId: row.linkId,
      idempotencyKey: input.idempotencyKey,
      result,
    });
    expect(links.remove).toHaveBeenCalledWith(tx, userid, row.linkId);
    expect(commit).toHaveBeenCalledOnce();
  });
  it("链接失效写入失败时回滚整个提交，不返回成功", async () => {
    fixture.links.remove.mockResolvedValue(false);
    await expect(
      createPaymentLinkUseCases(fixture.deps, fixture.links).submitOrder(input)
    ).rejects.toMatchObject({ code: "PAYMENT_LINK_NOT_FOUND" });
    expect(fixture.rollback).toHaveBeenCalledOnce();
    expect(fixture.commit).not.toHaveBeenCalled();
    expect(fixture.deps.transactions.run).toHaveBeenCalledOnce();
  });
  it("回执写入失败时回滚且不单独消费链接", async () => {
    fixture.links.saveReceipt.mockRejectedValue(new Error("receipt write failed"));
    await expect(
      createPaymentLinkUseCases(fixture.deps, fixture.links).submitOrder(input)
    ).rejects.toThrow("receipt write failed");
    expect(fixture.links.remove).not.toHaveBeenCalled();
    expect(fixture.rollback).toHaveBeenCalledOnce();
    expect(fixture.commit).not.toHaveBeenCalled();
  });
  it("成功后同键重试读取原回执，不重新取价、分配库存或创建订单", async () => {
    const { deps, links } = fixture;
    const useCases = createPaymentLinkUseCases(deps, links);
    const result = await useCases.submitOrder(input);
    row.deletedAt = fixture.future;
    links.receipt.mockResolvedValue({
      linkId: row.linkId,
      idempotencyKey: input.idempotencyKey,
      result,
    });
    expect(await useCases.submitOrder(input)).toEqual(result);
    expect(deps.orders.insert).toHaveBeenCalledOnce();
    expect(deps.quotes.insert).toHaveBeenCalledOnce();
    expect(deps.carts.saveMutation).toHaveBeenCalledOnce();
    expect(links.remove).toHaveBeenCalledOnce();
  });
  it("相同用户的同键请求不能换用另一个链接", async () => {
    const receipt = {
      linkId: "other-link",
      idempotencyKey: input.idempotencyKey,
      result: {},
    } as PaymentLinkReceipt;
    fixture.links.receipt.mockResolvedValue(receipt);
    await expect(
      createPaymentLinkUseCases(fixture.deps, fixture.links).submitOrder(input)
    ).rejects.toMatchObject({ code: "INVALID_PAYMENT_LINK_ORDER" });
    expect(fixture.deps.orders.insert).not.toHaveBeenCalled();
    expect(fixture.deps.carts.ensure).not.toHaveBeenCalled();
  });
  it("已删除链接且无原回执时不可重新下单", async () => {
    row.deletedAt = fixture.future;
    await expect(
      createPaymentLinkUseCases(fixture.deps, fixture.links).submitOrder(input)
    ).rejects.toMatchObject({ code: "PAYMENT_LINK_NOT_FOUND" });
    expect(fixture.deps.carts.ensure).not.toHaveBeenCalled();
  });
  it("保留旧幂等键，旧订单缺少完整回执时禁止再次建单", async () => {
    fixture.deps.orders.find.mockResolvedValue({
      orderGroupId: "legacy",
      cartId: "cart",
      cartVersion: 1,
      quoteId: "old-quote",
      source: "AI",
      response: null,
    });
    await expect(
      createPaymentLinkUseCases(fixture.deps, fixture.links).submitOrder(input)
    ).rejects.toMatchObject({ code: "PAYMENT_LINK_UNAVAILABLE" });
    expect(fixture.deps.orders.find).toHaveBeenCalledWith(fixture.tx, userid, "link-order-request");
    expect(fixture.deps.carts.ensure).not.toHaveBeenCalled();
    expect(fixture.deps.orders.insert).not.toHaveBeenCalled();
  });
  it("128 字符请求键规范化后仍能写入数据库键字段", async () => {
    fixture.deps.runtime.hash.mockImplementation(() => "h".repeat(64));
    await createPaymentLinkUseCases(fixture.deps, fixture.links).submitOrder({
      ...input,
      idempotencyKey: "k".repeat(128),
    });
    const key = fixture.deps.orders.insert.mock.calls[0][1].idempotencyKey;
    expect(key).toBe("link-order~" + "h".repeat(64));
    expect(fixture.deps.carts.saveMutation.mock.calls[0][2].length).toBeLessThanOrEqual(128);
  });
  it("失效链接的普通读取仍返回不存在", async () => {
    row.deletedAt = fixture.future;
    await expect(
      createPaymentLinkUseCases(fixture.deps, fixture.links).get(input.token)
    ).rejects.toMatchObject({ code: "PAYMENT_LINK_NOT_FOUND" });
  });
  it("稳定链接 ID 不能绑定其他用户的记录", async () => {
    fixture.links.byId.mockResolvedValue({ ...row, userid: "another-user" });
    await expect(
      createPaymentLinkUseCases(fixture.deps, fixture.links).create({
        userid,
        linkId: taskId,
        productId: "sku",
        quantity: 1,
      })
    ).rejects.toMatchObject({ code: "INVALID_PAYMENT_LINK_REQUEST" });
    expect(fixture.links.insert).not.toHaveBeenCalled();
  });
  it("无下单授权时不创建订单，并回滚本次购物车和报价", async () => {
    fixture.deps.facts.lockUser.mockResolvedValue({ authorized: false });
    await expect(
      createPaymentLinkUseCases(fixture.deps, fixture.links).submitOrder(input)
    ).rejects.toMatchObject({ code: "AUTHORIZATION_REQUIRED" });
    expect(fixture.deps.orders.insert).not.toHaveBeenCalled();
    expect(fixture.links.remove).not.toHaveBeenCalled();
    expect(fixture.rollback).toHaveBeenCalledOnce();
  });
});
