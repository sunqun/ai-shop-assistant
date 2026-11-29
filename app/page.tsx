"use client";

import { AssistantDocker } from "@/features/assistant/components/assistant-dock";
import type { GetProductsParams } from "../components/home/type";
import { ArrowRight, Package, Search, Tags, X } from "lucide-react";
import { ProductCard } from "../components/home/productCard";
import { Header } from "../components/home/header";
import { useCatalog } from "../components/home/use-catalog";

export default function HomePage() {
  const {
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
    loadMoreRef,
    resultsScrollRef,
    setQuery,
    setCategoryId,
    setSort,
    setReload,
    handleAdd,
    loadMore,
  } = useCatalog();

  return (
    <div className="shop-home">
      <div className="shop-home__content">
        <Header />
        <div className="shop-body">
          <aside className="shop-filters" aria-label="商品筛选">
            <div className="shop-filter-group">
              <span className="shop-filter-label">
                <Tags size={14} />
                品类
              </span>
              {categoryList.map((item) => (
                <button
                  key={item.id}
                  className={categoryId === item.id ? "shop-filter is-active" : "shop-filter"}
                  type="button"
                  onClick={() => setCategoryId(item.id)}
                >
                  {item.name}
                  <span className="shop-filter__count">{item.count}</span>
                  {categoryId === item.id ? (
                    <ArrowRight size={15} className="shop-filter__check" />
                  ) : null}
                </button>
              ))}
            </div>
          </aside>
          <div className="shop-results" ref={resultsScrollRef}>
            <div className="results-header">
              <div className="results-header__heading">
                <span className="results-header__title">
                  <Package size={15} />
                  商品
                </span>
              </div>
              <label className="shop-search">
                <span className="sr-only">搜索商品</span>
                <Search size={16} aria-hidden="true" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索商品名称"
                />
                {query ? (
                  <button
                    className="shop-search__clear"
                    type="button"
                    aria-label="清除搜索"
                    onClick={() => setQuery("")}
                  >
                    <X size={14} />
                  </button>
                ) : null}
              </label>
              <label className="shop-sort">
                <span className="sr-only">排序</span>
                <select value={sort} onChange={(event) => setSort(event.target.value as NonNullable<GetProductsParams["sort"]>)}>
                  <option value="recommended">推荐排序</option>
                  <option value="rating">评分优先</option>
                  <option value="price-low">价格由低到高</option>
                  <option value="price-high">价格由高到低</option>
                </select>
              </label>
            </div>
            {productsState === "loading" ? (
              <div className="empty-state">
                <h2>正在加载商品…</h2>
              </div>
            ) : productsState === "error" ? (
              <div className="empty-state">
                <h2>商品暂时无法加载</h2>
                <p>请稍后重试。</p>
                <button
                  className="button button--soft"
                  type="button"
                  onClick={() => setReload((count) => count + 1)}
                >
                  重新加载
                </button>
              </div>
            ) : products.length ? (
              <div className="product-grid">
                {products.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    added={addedId === product.id}
                    adding={addingId === product.id}
                    onAdd={handleAdd}
                  />
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <h2>没有找到匹配商品</h2>
                <p>尝试调整关键词或清除筛选条件。</p>
                <button
                  className="button button--soft"
                  type="button"
                  onClick={() => {
                    setCategoryId("");
                    setQuery("");
                  }}
                >
                  清除筛选
                </button>
              </div>
            )}
            <div ref={loadMoreRef} className="load-more" aria-live="polite">
              {loadingMore ? "正在加载更多商品…" : loadMoreError ? (
                <button type="button" className="button button--soft" onClick={() => void loadMore(true)}>加载失败，点击重试</button>
              ) : productsState === "ready" && nextCursor ? "继续下拉加载更多" : ""}
            </div>
          </div>
        </div>
      </div>
      {/* 助手dock */}
      <AssistantDocker embedded />
    </div>
  );
}
