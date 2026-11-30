import { describe, expect, it } from "vitest";
import {
  promotionAAvailable,
  promotionCEligible,
} from "@/lib/domain/promotion/promotion-eligibility";
import {
  quoteExpiry,
  selectItems,
  validUntil,
  assertReservations,
} from "@/lib/domain/commerce/quote-rules";
import { cartExpiry } from "@/lib/domain/commerce/cart-rules";
import { reservationReleaseStatus } from "@/lib/domain/inventory/reservations";
import type { CartItem, Reservation } from "@/lib/domain/commerce/models";

const now = Date.parse("2026-11-29T00:00:00Z");
const item: CartItem = {
  skuId: "sku",
  productId: "product",
  requestedQuantity: 2,
  allocatedQuantity: 2,
  unavailableQuantity: 0,
};
const reservation: Reservation = {
  cartId: "cart",
  skuId: "sku",
  quantity: 2,
  status: "ACTIVE",
  expiresAt: new Date(now + 1).toISOString(),
};

describe("交易领域规则", () => {
  it.each([
    [[], true],
    [["B", "B+C"], true],
    [["A+B"], false],
    [["A+B+C"], false],
  ] as const)("历史核销优惠 %j 决定 A 资格 %s", (promotions, expected) => {
    expect(promotionAAvailable({ consumedPromotions: [...promotions] })).toBe(expected);
  });
  it.each([
    [false, false, false],
    [false, true, true],
    [true, false, true],
    [true, true, true],
  ])("任务归属 %s 和 MCP 凭证 %s 决定 C 资格 %s", (ownsTask, mcpAuthorized, expected) => {
    expect(promotionCEligible({ ownsTask, mcpAuthorized })).toBe(expected);
  });
  it("到期时刻立即失效，非法日期不视为有效预留", () => {
    expect(validUntil(new Date(now).toISOString(), now)).toBe(false);
    expect(validUntil("invalid", now)).toBe(false);
    expect(validUntil(reservation.expiresAt, now)).toBe(true);
  });
  it("报价不超过 15 分钟及购物车剩余有效期", () => {
    expect(quoteExpiry(cartExpiry(now), now)).toBe(new Date(now + 15 * 60 * 1000).toISOString());
    expect(quoteExpiry(reservation.expiresAt!, now)).toBe(reservation.expiresAt);
  });
  it("只选择报价绑定的条目，缺失、重复或空范围不能扩大结算", () => {
    expect(selectItems([item], ["sku"], true)).toEqual([item]);
    for (const selected of [[], ["missing"], ["sku", "sku"], [1], {}])
      expect(() => selectItems([item], selected, true)).toThrow("QUOTE_EXPIRED");
  });
  it("预留必须匹配购物车、SKU、数量、状态及到期时间", () => {
    expect(() => assertReservations("cart", [item], [reservation], now, true)).not.toThrow();
    for (const changed of [
      { cartId: "other" },
      { quantity: 1 },
      { status: "CONSUMED" as const },
      { expiresAt: new Date(now).toISOString() },
    ]) {
      expect(() =>
        assertReservations("cart", [item], [{ ...reservation, ...changed }], now, true)
      ).toThrow("CART_RESERVATION_EXPIRED");
    }
  });
  it("过期预留释放为 EXPIRED；当前购物车未过期预留释放为 RELEASED", () => {
    expect(reservationReleaseStatus(reservation, "other", now)).toBeNull();
    expect(reservationReleaseStatus(reservation, "cart", now)).toBe("RELEASED");
    expect(reservationReleaseStatus(reservation, "other", now + 1)).toBe("EXPIRED");
    expect(
      reservationReleaseStatus({ ...reservation, status: "CONSUMED" }, "cart", now + 1)
    ).toBeNull();
  });
});
