"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { CartItemInput } from "@/contracts/cart";
import type { RequestResult } from "@/lib/client/request";
import type { CatalogCategory, CatalogProduct, GetProductsParams } from "../types";
import { getCategoriesRequest, getProductsRequest } from "../client/api";

const PAGE_SIZE = 20;

type CatalogActions = {
  addToCart: (item: CartItemInput, maxQuantity: number) => Promise<RequestResult<{ reachedLimit: boolean }>>;
  animateProductToCart: (source: HTMLElement, target: HTMLElement) => void;
};

/** 首页商品目录：分类、商品列表、游标分页与加购反馈。 */
export function useCatalog({ addToCart, animateProductToCart }: CatalogActions) {
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [productsState, setProductsState] = useState<"loading" | "ready" | "error">("loading");
  const [query, setQuery] = useState("");
  const keyword = useDeferredValue(query);
  const [categoryId, setCategoryId] = useState("");
  const [sort, setSort] = useState<NonNullable<GetProductsParams["sort"]>>("recommended");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const generation = useRef(0);
  const moreInFlight = useRef<string | null>(null);
  const loadedScope = useRef<string | null>(null);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const resultsScrollRef = useRef<HTMLDivElement>(null);

  /** 获取商品类目列表 */
  const getCategories = useCallback(async (): Promise<void> => {
    const result = await getCategoriesRequest();
    if (!result.success) return;
    setCategories(result.data?.categories || []);
  }, []);

  const categoryList = useMemo(() => {
    const total = categories.reduce((sum, item) => sum + item.count, 0);
    return [{ id: "", name: "全部商品", count: total }, ...categories];
  }, [categories]);

  // 获取商品列表
  useEffect(() => {
    let active = true;
    const current = ++generation.current;
    loadedScope.current = null;
    moreInFlight.current = null;
    setProducts([]);
    setNextCursor(null);
    setLoadingMore(false);
    setLoadMoreError(false);
    async function loadProducts() {
      setProductsState("loading");
      const result = await getProductsRequest({ categoryId, keyword, sort, pageSize: PAGE_SIZE });
      if (!active || generation.current !== current) return;
      if (!result.success) {
        setProductsState("error");
        return;
      }
      setProducts(result.data.products);
      setNextCursor(result.data.nextCursor);
      loadedScope.current = JSON.stringify([categoryId, keyword, sort]);
      setProductsState("ready");
    }
    loadProducts();
    return () => {
      active = false;
      if (generation.current === current) generation.current += 1;
    };
  }, [categoryId, keyword, sort, reload]);

  // 排序在服务端作用于完整结果集；续页失败保留已有商品，并允许原游标重试。
  const loadMore = useCallback(async (retry = false) => {
    if (loadedScope.current !== JSON.stringify([categoryId, keyword, sort]) ||
        productsState !== "ready" || !nextCursor || moreInFlight.current || (loadMoreError && !retry)) return;
    const current = generation.current;
    moreInFlight.current = nextCursor;
    setLoadingMore(true);
    setLoadMoreError(false);
    const result = await getProductsRequest({ categoryId, keyword, sort, pageSize: PAGE_SIZE, cursor: nextCursor });
    if (generation.current !== current) return;
    moreInFlight.current = null;
    setLoadingMore(false);
    if (!result.success) { setLoadMoreError(true); return; }
    setProducts((previous) => {
      const ids = new Set(previous.map((product) => product.id));
      return [...previous, ...result.data.products.filter((product) => !ids.has(product.id))];
    });
    setNextCursor(result.data.nextCursor);
  }, [productsState, nextCursor, loadMoreError, categoryId, keyword, sort]);

  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void loadMore();
      },
      { root: resultsScrollRef.current, rootMargin: "240px" }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [loadMore]);

  async function handleAdd(product: CatalogProduct) {
    if (!product.stock) return;
    const source = Array.from(document.querySelectorAll<HTMLElement>("[data-product-visual]")).find(
      (element) => element.dataset.productVisual === product.id
    );
    const target = document.querySelector<HTMLElement>("[data-cart-target]");
    setAddingId(product.id);
    try {
      const result = await addToCart(
        { id: product.id, quantity: 1, sku: product.id },
        product.stock
      );
      if (!result.success) return;
      setAddedId(product.id);
      if (source && target) animateProductToCart(source, target);
      window.setTimeout(() => setAddedId((id) => (id === product.id ? null : id)), 1800);
    } finally {
      setAddingId(null);
    }
  }

  useEffect(() => {
    getCategories();
  }, [getCategories]);

  return {
    products,
    categoryList,
    productsState,
    query,
    categoryId,
    sort,
    nextCursor,
    loadingMore,
    loadMoreError,
    addedId,
    addingId,
    reload,
    loadMoreRef,
    resultsScrollRef,
    setQuery,
    setCategoryId,
    setSort,
    setReload,
    handleAdd,
    loadMore,
  };
}
