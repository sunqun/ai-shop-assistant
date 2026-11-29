"use client";

import { getProductsByIdsRequest } from "@/features/catalog/client/api";
import { invalidateCart } from "@/features/cart/client/invalidation";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth";
import type { CartLine, CatalogProduct, CartQuote, UserCartItem } from "./type";
import {
  fetchCartRequest,
  quoteCartRequest,
  reconcileCartRequest,
  submitOrderRequest,
} from "@/features/cart/client/api";

/** 普通购物车页面状态：目录、购物车、报价、勾选与下单。 */
export function useCart() {
  const router = useRouter();
  const { user, loading: authLoading, openLogin } = useAuth();
  const [items, setItems] = useState<UserCartItem[]>([]);
  const [inventoryState, setInventoryState] = useState<"idle" | "loading" | "ready" | "error">(
    "idle"
  );
  const [cartVersion, setCartVersion] = useState<number | null>(null);
  const [quoteState, setQuoteState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [catalog, setCatalog] = useState<Map<string, CatalogProduct>>(new Map());
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState(false);
  const productIdsKey = [...new Set(items.map((item) => item.productId))].sort().join(",");
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [selectedSkus, setSelectedSkus] = useState<string[]>([]);
  const [quoteContext, setQuoteContext] = useState("");
  const selectedSkuIds = items
    .filter((item) => item.allocatedQuantity > 0 && selectedSkus.includes(item.skuId))
    .map((item) => item.skuId)
    .sort();
  const selectionKey = JSON.stringify(selectedSkuIds);
  const contextKey = `${user?.userid ?? ""}:${cartVersion}:${selectionKey}`;
  const currentQuote = quoteContext === contextKey && inventoryState === "ready" ? quote : null;
  const selectionDisabled = submitting || inventoryState !== "ready";
  const selectableSkuIds = items
    .filter((item) => item.allocatedQuantity > 0)
    .map((item) => item.skuId);

  useEffect(() => {
    let active = true;
    setCatalogLoading(true);
    setCatalogError(false);
    getProductsByIdsRequest(productIdsKey ? productIdsKey.split(",") : [])
      .then((result) => {
        if (!active) return;
        if (!result.success) { setCatalogError(true); return; }
        const map = new Map<string, CatalogProduct>();
        for (const product of result.data.products) map.set(product.id, product);
        setCatalog(map);
      })
      .finally(() => {
        if (active) setCatalogLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productIdsKey]);

  useEffect(() => {
    setIdempotencyKey(crypto.randomUUID());
  }, []);

  useEffect(() => {
    if (!user) {
      setItems([]);
      setSelectedSkus([]);
      setCartVersion(null);
      setQuote(null);
      setQuoteState("idle");
      setInventoryState("idle");
      return;
    }
    let active = true;
    setInventoryState("loading");
    fetchCartRequest().then((result) => {
      if (!active) return;
      if (!result.success) {
        setInventoryState("error");
        return;
      }
      const cart = result.data;
      setItems(cart.items);
      setSelectedSkus(cart.items.filter((item) => item.allocatedQuantity > 0).map((item) => item.skuId));
      setCartVersion(cart.items.length ? cart.cartVersion : null);
      setInventoryState("ready");
    });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (cartVersion === null || !selectedSkuIds.length || inventoryState !== "ready") {
      setQuote(null);
      setQuoteState("idle");
      return;
    }
    let active = true;
    setQuote(null);
    setQuoteState("loading");
    quoteCartRequest(cartVersion, JSON.parse(selectionKey) as string[]).then((result) => {
      if (!active) return;
      if (!result.success) {
        setQuote(null);
        setQuoteState("error");
        return;
      }
      setQuote(result.data.quote);
      setQuoteContext(contextKey);
      setIdempotencyKey(crypto.randomUUID());
      setQuoteState("ready");
    });
    return () => {
      active = false;
    };
  }, [cartVersion, selectionKey, contextKey, selectedSkuIds.length, inventoryState]);

  const rows = useMemo<CartLine[]>(
    () =>
      items
        .map((item) => ({ item, product: catalog.get(item.productId) }))
        .filter((row): row is CartLine => Boolean(row.product)),
    [items, catalog]
  );

  async function applyItems(nextItems: UserCartItem[]) {
    if (selectionDisabled) return;
    setItems(nextItems);
    setInventoryState("loading");
    const result = await reconcileCartRequest(
      nextItems.map((item) => ({
        id: item.skuId,
        quantity: item.requestedQuantity,
        sku: item.skuId,
      }))
    );
    if (!result.success) {
      setInventoryState("error");
      return;
    }
    invalidateCart();
    const bySku = new Map(
      result.data.allocations.map((allocation) => [allocation.skuId, allocation])
    );
    setItems(
      nextItems.map((item) => {
        const allocation = bySku.get(item.skuId);
        return allocation
          ? {
              ...item,
              requestedQuantity: allocation.quantity,
              allocatedQuantity: allocation.allocatedQuantity,
              unavailableQuantity: allocation.unavailableQuantity,
            }
          : item;
      })
    );
    setCartVersion(nextItems.length ? result.data.cartVersion : null);
    setInventoryState("ready");
  }

  function handleQuantityChange(skuId: string, quantity: number) {
    applyItems(
      items.map((entry) =>
        entry.skuId === skuId ? { ...entry, requestedQuantity: quantity } : entry
      )
    );
  }

  function handleRemove(skuId: string) {
    applyItems(items.filter((entry) => entry.skuId !== skuId));
  }

  function handleSelectSku(skuId: string, checked: boolean) {
    setSelectedSkus((current) =>
      checked ? [...new Set([...current, skuId])] : current.filter((sku) => sku !== skuId)
    );
  }

  function handleSelectAll(checked: boolean) {
    setSelectedSkus(checked ? selectableSkuIds : []);
  }

  async function createOrder() {
    if (!currentQuote || quoteState !== "ready" || !selectedSkuIds.length || cartVersion === null || submitting) return;
    setSubmitting(true);
    const result = await submitOrderRequest(cartVersion, currentQuote.quoteId, idempotencyKey);
    setSubmitting(false);
    if (!result.success) {
      setIdempotencyKey((current) => current || crypto.randomUUID());
      return;
    }
    invalidateCart();
    router.push("/orders");
  }

  return {
    user,
    authLoading,
    openLogin,
    rows,
    items,
    selectedSkuIds,
    selectableSkuIds,
    selectionDisabled,
    currentQuote,
    quoteState,
    inventoryState,
    submitting,
    catalogLoading,
    catalogError,
    handleSelectSku,
    handleSelectAll,
    handleQuantityChange,
    handleRemove,
    createOrder,
  };
}
