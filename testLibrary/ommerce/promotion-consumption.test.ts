// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { createQuoteUseCases } from "@/lib/application/quotes/use-cases";
import { createOrderSubmissionUseCases } from "@/lib/application/orders/use-cases";
import { commerceFixture, userid, taskId } from "./commerce-fixture";
let fixture: ReturnType<typeof commerceFixture>;
beforeEach(() => {
  fixture = commerceFixture();
});
const orderInput = { userid, cartVersion: 1, quoteId: "quote", idempotencyKey: "key" };
describe("优惠资格与事务核销", () => {
  it.each(["WEB", "AI"] as const)(
    "%s 历史订单使用过 A 后，新报价不再使用 A，B 仍免运",
    async (source) => {
      fixture.cart.source = source;
      fixture.deps.facts.consumedPromotions.mockResolvedValue(["A+B"]);
      const result = await createQuoteUseCases(fixture.deps).quote({
        userid,
        cartVersion: 1,
        expectedSource: source,
      });
      expect(result.quote).toMatchObject({
        promotion: "B",
        discountMinor: 0,
        shippingMinor: 0,
        totalDueMinor: 100000,
      });
      expect(fixture.deps.facts.consumedPromotions).toHaveBeenCalledWith(fixture.tx, userid);
    }
  );
  it("报价不核销 A；重复报价仍可预览 A", async () => {
    const useCases = createQuoteUseCases(fixture.deps);
    for (let i = 0; i < 2; i++)
      expect((await useCases.quote({ userid, cartVersion: 1 })).quote.promotion).toBe("A+B");
    expect(fixture.deps.quotes.consume).not.toHaveBeenCalled();
    expect(fixture.deps.orders.insert).not.toHaveBeenCalled();
  });
  it.each([undefined, taskId])(
    "AI 来源报价 %s 未绑定有效任务时不享受 C",
    async (shoppingTaskId) => {
      fixture.cart.source = "AI";
      expect(
        (
          await createQuoteUseCases(fixture.deps).quote({
            userid,
            cartVersion: 1,
            expectedSource: "AI",
            shoppingTaskId,
          })
        ).quote
      ).toMatchObject({ promotion: "A+B", totalDueMinor: 90000 });
    }
  );
  it("服务端核实属于当前用户的任务享受满减后 95 折，并绑定任务", async () => {
    const { deps, tx } = fixture;
    fixture.cart.source = "AI";
    deps.facts.ownsTask.mockResolvedValue(true);
    expect(
      (
        await createQuoteUseCases(deps).quote({
          userid,
          cartVersion: 1,
          expectedSource: "AI",
          shoppingTaskId: taskId,
        })
      ).quote
    ).toMatchObject({ promotion: "A+B+C", totalDueMinor: 85500 });
    expect(deps.facts.ownsTask).toHaveBeenCalledWith(tx, userid, taskId);
    expect(deps.quotes.insert).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ shoppingTaskId: taskId })
    );
  });
  it("带已验证 MCP 上下文的 AI 报价享受 C", async () => {
    fixture.cart.source = "AI";
    expect(
      (
        await createQuoteUseCases(fixture.deps).quote({
          userid,
          cartVersion: 1,
          expectedSource: "AI",
          mcpAuthorized: true,
        })
      ).quote
    ).toMatchObject({ promotion: "A+B+C", totalDueMinor: 85500 });
  });
  it("带 MCP 上下文的 AI 下单再次验证 C 资格并核销报价", async () => {
    fixture.cart.source = "AI";
    Object.assign(fixture.quote, { promotion: "A+B+C", discountMinor: 14500, totalMinor: 85500 });
    await createOrderSubmissionUseCases(fixture.deps).submitAiOrder({
      ...orderInput,
      mcpAuthorized: true,
    });
    expect(fixture.deps.quotes.consume).toHaveBeenCalledWith(fixture.tx, "quote");
    expect(fixture.commit).toHaveBeenCalledOnce();
  });
  it.each(["WEB", "AI"] as const)("%s 下单时发现 A 已被使用，拒绝旧报价并回滚", async (source) => {
    fixture.cart.source = source;
    fixture.deps.facts.consumedPromotions.mockResolvedValue(["A+B"]);
    const useCases = createOrderSubmissionUseCases(fixture.deps);
    await expect(
      (source === "WEB" ? useCases.submitWebOrder : useCases.submitAiOrder)(orderInput)
    ).rejects.toMatchObject({ code: "QUOTE_EXPIRED" });
    expect(fixture.deps.inventory.adjust).not.toHaveBeenCalled();
    expect(fixture.deps.orders.insert).not.toHaveBeenCalled();
    expect(fixture.rollback).toHaveBeenCalledOnce();
    expect(fixture.deps.facts.lockUser.mock.invocationCallOrder[0]).toBeLessThan(
      fixture.deps.facts.consumedPromotions.mock.invocationCallOrder[0]
    );
  });
  it("任务报价不能在独立提交入口使用", async () => {
    fixture.cart.source = "AI";
    fixture.quote.shoppingTaskId = taskId;
    await expect(
      createOrderSubmissionUseCases(fixture.deps).submitAiOrder(orderInput)
    ).rejects.toMatchObject({ code: "QUOTE_EXPIRED" });
    expect(fixture.deps.inventory.adjust).not.toHaveBeenCalled();
  });
  it("任务下单再次验证 C 资格", async () => {
    fixture.cart.source = "AI";
    fixture.deps.facts.ownsTask.mockResolvedValue(true);
    Object.assign(fixture.quote, {
      shoppingTaskId: taskId,
      promotion: "A+B+C",
      discountMinor: 14500,
      totalMinor: 85500,
    });
    await createOrderSubmissionUseCases(fixture.deps).submitAiOrder({
      ...orderInput,
      idempotencyKey: "shopping:" + taskId + ":order",
    });
    expect(fixture.deps.quotes.consume).toHaveBeenCalledWith(fixture.tx, "quote");
    expect(fixture.commit).toHaveBeenCalledOnce();
  });
  it("建单失败时回滚同一事务，不核销报价", async () => {
    fixture.deps.orders.insert.mockRejectedValue(new Error("database interrupted"));
    await expect(
      createOrderSubmissionUseCases(fixture.deps).submitWebOrder(orderInput)
    ).rejects.toThrow("database interrupted");
    expect(fixture.deps.quotes.consume).not.toHaveBeenCalled();
    expect(fixture.rollback).toHaveBeenCalledOnce();
    expect(fixture.commit).not.toHaveBeenCalled();
  });
  it("旧计价规则的报价必须重新获取", async () => {
    fixture.quote.ruleVersion = "old-rule";
    await expect(
      createOrderSubmissionUseCases(fixture.deps).submitWebOrder(orderInput)
    ).rejects.toMatchObject({ code: "QUOTE_EXPIRED" });
    expect(fixture.deps.inventory.adjust).not.toHaveBeenCalled();
  });
  it("成功订单同键重试返回原结果，不再次核销或消费库存", async () => {
    const response = {
      orderGroupId: "existing",
      source: "WEB" as const,
      orders: [{ orderId: "order" }],
      audit: { provenance: "web" as const, userId: userid },
    };
    fixture.deps.orders.find.mockResolvedValue({
      orderGroupId: "existing",
      cartId: "cart",
      cartVersion: 1,
      quoteId: "quote",
      source: "WEB",
      response,
    });
    expect(await createOrderSubmissionUseCases(fixture.deps).submitWebOrder(orderInput)).toEqual(
      response
    );
    expect(fixture.deps.facts.consumedPromotions).not.toHaveBeenCalled();
    expect(fixture.deps.inventory.adjust).not.toHaveBeenCalled();
    expect(fixture.deps.quotes.consume).not.toHaveBeenCalled();
  });
});
