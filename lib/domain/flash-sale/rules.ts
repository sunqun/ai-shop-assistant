import { AppError } from "@/lib/errors";
import type { FlashSalePrice, FlashSaleReservation } from "./types";
import type { FlashSaleSettlement } from "./types";
import type { CartItem, StockRecord } from "@/lib/domain/commerce/models";
import type { ProductSearchIntent } from "@/lib/domain/catalog/types";
import { parseNumericValue } from "@/lib/domain/catalog/measurement";

export const FLASH_SALE_PRODUCT_ID = "P031";
export const FLASH_SALE_PRICE_MINOR = 88800;
export const FLASH_SALE_LIMIT = 100;
export const FLASH_SALE_DELAY_MS = 60_000;
export class FlashSaleError extends AppError {}

export function canReserveFlashSale(query: string, intent: ProductSearchIntent): boolean {
  const subjects = new Set(["福袋", "限量福袋", "双11限量福袋", "雙11限量福袋", "p031"]);
  const quantities = [...query.matchAll(/(\d+(?:\.\d+)?|[零〇一二两兩三四五六七八九十百]+)\s*(?:组|組|份|袋|件|个|個)/gu)];
  return /(?:福袋|P031)/iu.test(query) &&
    quantities.every((match) => parseNumericValue(match[1]) === 1) &&
    (intent.quantity === undefined || intent.quantity === 1) &&
    intent.keywords.every((keyword) => subjects.has(keyword.replace(/\s/gu, "").toLowerCase())) &&
    (!intent.brand || intent.brand === "Agent-Ready 商店") &&
    (!intent.category || ["限量活動", "限量活动"].includes(intent.category)) &&
    !intent.unresolvedConditions?.length && !intent.requiredConditions?.length &&
    !intent.numericConstraints?.length && !intent.excludeTerms?.length &&
    !intent.excludeBrands?.length && !intent.excludeCategories?.length &&
    !intent.preferences?.length && intent.minPrice === undefined && intent.maxPrice === undefined &&
    intent.minRating === undefined;
}

export function flashSaleExecutionAt(now: number): string {
  return new Date(now + FLASH_SALE_DELAY_MS).toISOString();
}

export function flashSalePriceMatches(before: FlashSalePrice, after: FlashSalePrice): boolean {
  return before.subtotalMinor === after.subtotalMinor &&
    before.discountMinor === after.discountMinor &&
    before.shippingMinor === after.shippingMinor &&
    before.totalDueMinor === after.totalDueMinor &&
    before.ruleVersion === after.ruleVersion &&
    before.promotion === after.promotion;
}

export function assertFlashSaleCancellable(reservation: FlashSaleReservation): void {
  if (reservation.status !== "scheduled" && reservation.status !== "canceled")
    throw new FlashSaleError("FLASH_SALE_NOT_CANCELLABLE", "预约已开始执行或已结束，请查看实际结果。");
}

export function assertFlashSaleDue(reservation: FlashSaleReservation, now: number): void {
  if (Date.parse(reservation.executeAt) > now)
    throw new FlashSaleError("FLASH_SALE_NOT_DUE", "尚未到预约执行时间。");
}

export function assertFlashSaleItems(items: CartItem[], settlement?: FlashSaleSettlement): void {
  if (!settlement) {
    if (items.some((item) => item.productId === FLASH_SALE_PRODUCT_ID))
      throw new FlashSaleError("FLASH_SALE_RESERVATION_REQUIRED", "福袋调试期间仅支持在 AI 助手中预约抢购。");
    return;
  }
  if (items.length !== 1 || items[0].productId !== FLASH_SALE_PRODUCT_ID ||
      items[0].requestedQuantity !== 1 || items[0].allocatedQuantity !== 1)
    throw new FlashSaleError("FLASH_SALE_INVALID_ITEMS", "福袋须独立结算，每个账号限购一组。");
}

export function assertFlashSaleStock(items: CartItem[], stocks: StockRecord[]): void {
  const stock = stocks.find((value) => value.skuId === items[0].skuId);
  if (!stock || stock.onHand - stock.reserved < 1)
    throw new FlashSaleError("OUT_OF_STOCK", "福袋已售罄。");
}

export function flashSalePurchaseSlot(purchases: Array<{ userid: string }>, userid: string): number {
  if (purchases.some((purchase) => purchase.userid === userid))
    throw new FlashSaleError("FLASH_SALE_LIMIT_REACHED", "当前账号已经购买过福袋。");
  if (purchases.length >= FLASH_SALE_LIMIT) throw new FlashSaleError("OUT_OF_STOCK", "福袋已售罄。");
  return purchases.length + 1;
}

export function claimFlashSale(row: FlashSaleReservation, now: number, token: string): void {
  assertFlashSaleDue(row, now);
  row.status = "processing";
  row.operationToken = token;
  row.operationStartedAt = new Date(now).toISOString();
  row.revision++;
}

export function cancelFlashSale(row: FlashSaleReservation): void {
  assertFlashSaleCancellable(row);
  if (row.status === "canceled") return;
  row.status = "canceled";
  row.revision++;
}

export function finishFlashSale(row: FlashSaleReservation, orderGroupId: string): void {
  row.status = "ordered";
  row.orderGroupId = orderGroupId;
  row.operationToken = null;
  row.operationStartedAt = null;
  row.revision++;
}

export function failFlashSale(row: FlashSaleReservation, code: string): void {
  row.status = code === "OUT_OF_STOCK" ? "sold_out" :
    code === "FLASH_SALE_PRICE_CHANGED" || code === "QUOTE_EXPIRED" ? "price_changed" : "failed";
  row.errorCode = code;
  row.operationToken = null;
  row.operationStartedAt = null;
  row.revision++;
}
