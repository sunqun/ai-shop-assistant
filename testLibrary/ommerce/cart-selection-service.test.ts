// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { createQuoteUseCases } from "@/lib/application/quotes/use-cases";
import { createOrderSubmissionUseCases } from "@/lib/application/orders/use-cases";
import { commerceFixture, userid } from "./commerce-fixture";
let fixture: ReturnType<typeof commerceFixture>;
beforeEach(() => {
  fixture = commerceFixture();
  const { items, products, reservations, quote, deps, future } = fixture;
  items.splice(
    0,
    items.length,
    ...["a", "b"].map((id) => ({
      skuId: "sku-" + id,
      productId: id,
      requestedQuantity: 1,
      allocatedQuantity: 1,
      unavailableQuantity: 0,
    }))
  );
  products.clear();
  for (const [id, price] of [
    ["a", 100],
    ["b", 200],
  ] as const)
    products.set(id, { id, name: id.toUpperCase(), price, stock: 9, currency: "TWD" });
  reservations.splice(
    0,
    reservations.length,
    ...items.map((item) => ({
      cartId: "cart",
      skuId: item.skuId,
      quantity: 1,
      status: "ACTIVE" as const,
      expiresAt: future,
    }))
  );
  deps.inventory.lockSkus.mockResolvedValue(
    items.map((item) => ({ skuId: item.skuId, onHand: 10, reserved: 1 }))
  );
  Object.assign(quote, {
    selectedSkuIds: ["sku-a"],
    subtotalMinor: 10000,
    discountMinor: 0,
    shippingMinor: 10000,
    totalMinor: 20000,
    promotion: "B",
  });
});
describe("购物车勾选结算", () => {
  it("仅勾选商品参与小计和优惠，并保存报价范围", async () => {
    const { deps, tx } = fixture;
    const result = await createQuoteUseCases(deps).quote({
      userid,
      cartVersion: 1,
      expectedSource: "WEB",
      selectedSkuIds: ["sku-a"],
    });
    expect(result.quote.subtotalMinor).toBe(10000);
    expect(deps.facts.products).toHaveBeenCalledWith(tx, ["a"], true);
    expect(deps.quotes.insert).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ selectedSkuIds: ["sku-a"] })
    );
  });
  it.each([[], ["missing"], ["sku-a", "sku-a"]].map((selectedSkuIds) => ({ selectedSkuIds })))(
    "拒绝无效勾选 $selectedSkuIds",
    async ({ selectedSkuIds }) => {
      await expect(
        createQuoteUseCases(fixture.deps).quote({ userid, cartVersion: 1, selectedSkuIds })
      ).rejects.toMatchObject({ code: "INVALID_CART_SELECTION" });
      expect(fixture.deps.quotes.insert).not.toHaveBeenCalled();
      expect(fixture.commit).not.toHaveBeenCalled();
    }
  );
  it("下单仅消费勾选商品，未勾选商品和库存预留保留", async () => {
    const { deps, tx, commit } = fixture;
    await createOrderSubmissionUseCases(deps).submitWebOrder({
      userid,
      cartVersion: 1,
      quoteId: "quote",
      idempotencyKey: "key",
    });
    expect(deps.orders.insert.mock.calls[0][1].items).toEqual([
      { skuId: "sku-a", quantity: 1, unitPriceMinor: 10000, productName: "A" },
    ]);
    expect(deps.carts.removeItems).toHaveBeenCalledWith(tx, "cart", ["sku-a"]);
    expect(deps.inventory.adjust).toHaveBeenCalledExactlyOnceWith(tx, "sku-a", -1, -1);
    expect(commit).toHaveBeenCalledOnce();
  });
  it("报价范围缺失商品时拒绝下单，不能改成整车结算", async () => {
    fixture.quote.selectedSkuIds = ["missing"];
    await expect(
      createOrderSubmissionUseCases(fixture.deps).submitWebOrder({
        userid,
        cartVersion: 1,
        quoteId: "quote",
        idempotencyKey: "key",
      })
    ).rejects.toMatchObject({ code: "QUOTE_EXPIRED" });
    expect(fixture.deps.inventory.adjust).not.toHaveBeenCalled();
    expect(fixture.commit).not.toHaveBeenCalled();
  });
});
