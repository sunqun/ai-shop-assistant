import { invalidateCart } from "./invalidation";
import type { RequestResult } from "@/lib/client/request";
import type { CartItemInput } from "@/contracts/cart";
import { fetchCartRequest, reconcileCartRequest } from "./api";
export type { CartQuote, UserCartItem } from "@/contracts/cart";

function mergeCartItem(
  items: CartItemInput[],
  item: CartItemInput,
  maxQuantity: number
): { items: CartItemInput[]; reachedLimit: boolean } {
  const next = items.map((entry) => ({ ...entry }));
  const existing = next.find((entry) => entry.id === item.id);
  if (existing) {
    const requested = existing.quantity + item.quantity;
    existing.quantity = Math.min(requested, maxQuantity);
    if (item.sku) existing.sku = item.sku;
    return { items: next, reachedLimit: requested > maxQuantity };
  }
  next.push({ ...item, quantity: Math.min(item.quantity, maxQuantity) });
  return { items: next, reachedLimit: item.quantity > maxQuantity };
}

export async function addToCart(
  item: CartItemInput,
  maxQuantity: number
): Promise<RequestResult<{ reachedLimit: boolean }>> {
  // 从购物车中获取当前商品
  // 如果商品不存在，创建一个新商品
  // 如果商品存在，增加商品数量
  // 如果商品数量超过最大数量，设置商品数量为最大数量
  const cartResult = await fetchCartRequest();
  if (!cartResult.success) {
    return cartResult;
  }
  const cart = cartResult.data;
  const current = cart.items.map((entry) => ({
    id: entry.skuId,
    quantity: entry.requestedQuantity,
    sku: entry.skuId,
  }));
  const merged = mergeCartItem(current, item, maxQuantity);
  // 合并商品后，更新购物车
  const result = await reconcileCartRequest(merged.items);
  if (!result.success) {
    return result;
  }
  invalidateCart();
  return { success: true, data: { reachedLimit: merged.reachedLimit } };
}

