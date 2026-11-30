"use client";

import { useRouter } from "next/navigation";
import { PlaceholderCard } from "@/components/layout/page-shell";
import { CartRow } from "@/features/cart";
import { CartTotal } from "@/features/cart";
import { useCart } from "@/features/cart";

export default function CartPage() {
  const router = useRouter();
  const {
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
  } = useCart();

  if (catalogLoading || authLoading)
    return (
      <div className="empty-state">
        <p>正在加载购物车...</p>
      </div>
    );

  if (!user)
    return (
      <div className="empty-state">
        <h2>请先登录</h2>
        <p>购物车已关联到你的账号，登录后才能查看和管理购物车。</p>
        <button className="button button--primary" type="button" onClick={openLogin}>
          登录
        </button>
      </div>
    );

  if (catalogError || (items.length > 0 && rows.length !== items.length))
    return <div className="empty-state"><h2>部分购物车商品暂时无法读取</h2><p>请刷新后重试，购物车内容未被删除。</p></div>;

  if (!rows.length)
    return (
      <div className="stack">
        <PlaceholderCard
          title="购物车为空"
          description="加入商品后，这里将展示商品、规格、数量和小计。"
          actionHref="/"
          actionLabel="去逛商品"
        />
      </div>
    );

  return (
    <div className="cart-page">
      <header className="cart-heading">
        <div>
         {rows.length} 件商品
        </div>
        <button className="button button--ghost" type="button" onClick={() => router.push("/")}>
          继续购物
        </button>
      </header>

      <div className="cart-layout">
        <section className="cart-sheet" aria-label="购物车商品">
          <label className="cart-select-all">
            <input type="checkbox" aria-label="全选购物车商品" disabled={selectionDisabled}
              checked={selectedSkuIds.length > 0 && selectedSkuIds.length === selectableSkuIds.length}
              ref={(input) => { if (input) input.indeterminate = selectedSkuIds.length > 0 && selectedSkuIds.length < selectableSkuIds.length; }}
              onChange={(event) => handleSelectAll(event.target.checked)} />
            全选 · 已选 {selectedSkuIds.length} 件商品
          </label>
          <div className="cart-sheet__list">
            {rows.map((line) => (
              <CartRow
                key={line.item.skuId}
                line={line}
                checked={selectedSkuIds.includes(line.item.skuId)}
                disabled={selectionDisabled}
                onSelect={handleSelectSku}
                onQuantityChange={handleQuantityChange}
                onRemove={handleRemove}
              />
            ))}
          </div>
        </section>

        <CartTotal
          quote={currentQuote}
          quoteState={currentQuote ? quoteState : quoteState === "error" ? "error" : selectedSkuIds.length ? "loading" : "idle"}
          inventoryState={inventoryState}
          isAuthorized={user.isAuthorized}
          submitting={submitting}
          itemCount={selectedSkuIds.length}
          onPay={createOrder}
        />
      </div>
    </div>
  );
}
