"use client";

/**
 * AI 购物助手 Dock 组件。
 *
 * 提供：自然语言搜商品（带游标分页与历史）、查看商品详情/评论、
 * 加入购物车、直接下单、生成/删除支付短链等操作。
 * 可独立使用，也可通过 embedded 内嵌到其它页面。
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { reconcileAiCartRequest, quoteAiCartRequest, submitAiOrderRequest } from "@/features/cart/client/api";
import { addToCart as persistCartItem } from "@/features/cart/client/actions";
import { useOptionalAuth } from "@/components/auth";
import { showToast } from "@/lib/client/toast";
import { ArrowRight, Bot } from "lucide-react";
import { PaymentLinks } from "@/features/payment-links/components/payment-links-panel";
import { usePaymentLinks } from "@/features/payment-links/hooks/use-payment-links";
import { ProductDetailDialog } from "./product-detail-dialog";
import { OrderResultDialog } from "./order-result-dialog";
import { useAssistantSearch } from "../hooks/use-assistant-search";
import type { AgentProduct, OrderReceipt } from "../types";

export function AssistantDocker({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter();
  const auth = useOptionalAuth();
  const user = auth?.user ?? null;
  const [query, setQuery] = useState("");
  const search = useAssistantSearch();
  const [aiQuantity, setAiQuantity] = useState(1);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [payingProductId, setPayingProductId] = useState<string | null>(null);
  const [orderReceipt, setOrderReceipt] = useState<OrderReceipt | null>(null);
  const paymentLinks = usePaymentLinks(user, aiQuantity);

  // 加入购物车（普通购物车，非 AI 直接下单）。
  async function addToCart(product: AgentProduct) {
    if (!product.stock) {
      showToast("该商品暂时缺货。", "info");
      return;
    }
    setAddingId(product.id);
    try {
      const result = await persistCartItem(
        { id: product.id, quantity: aiQuantity, sku: product.id },
        product.stock
      );
      if (!result.success) return;
      setAddedId(product.id);
      showToast(result.data.reachedLimit ? "已达到库存上限，已加入可用数量。" : "已加入购物车。", "success");
      // 1.6 秒后清除「已加入」提示，恢复按钮文案。
      window.setTimeout(() => setAddedId((id) => (id === product.id ? null : id)), 1600);
    } finally {
      setAddingId(null);
    }
  }

  // 直接下单流程：reconcile（锁定库存）→ quote（核价）→ submit（下单）→ 刷新库存 → 展示订单结果。
  async function payForProduct(product: AgentProduct) {
    if (!product.stock) {
      showToast("该商品暂时缺货。", "info");
      return;
    }
    setPayingProductId(product.id);
    try {
      // 1. 合并 AI 购物车并锁定库存。
      const cartResult = await reconcileAiCartRequest([{ id: product.id, quantity: aiQuantity }]);
      if (!cartResult.success) {
        setPayingProductId(null);
        return;
      }
      const cart = cartResult.data;
      // 全部缺货或没有任何分配数量时中止。
      if (cart.fullyOutOfStock || !cart.allocations.some((item) => item.allocatedQuantity > 0)) {
        showToast("当前商品暂时无库存，请稍后重试。", "info");
        setPayingProductId(null);
        return;
      }
      // 2. 基于购物车版本核价。
      const quoteResult = await quoteAiCartRequest(cart.cartVersion);
      if (!quoteResult.success) {
        setPayingProductId(null);
        return;
      }
      const quote = quoteResult.data;
      // 3. 用核价结果正式下单。
      const orderResult = await submitAiOrderRequest(cart.cartVersion, quote.quote.quoteId);
      if (!orderResult.success) {
        setPayingProductId(null);
        return;
      }
      const order = orderResult.data;
      // 汇总实际分配到的数量（可能受库存上限影响，与 aiQuantity 不一致）。
      const allocatedQuantity = cart.allocations.reduce((sum, item) => sum + item.allocatedQuantity, 0);
      try {
        const refreshed = await search.refreshProductAfterOrder(product.id);
        if (!refreshed) showToast("订单已建立，但商品库存刷新失败，请稍后刷新页面。");
      } catch {
        showToast("订单已建立，但商品库存刷新失败，请稍后刷新页面。");
      }
      // 构造订单回执，交给 OrderResultDialog 展示。
      setOrderReceipt({
        orderGroupId: order.orderGroupId,
        productName: product.name,
        quantity: allocatedQuantity,
        unitPrice: product.price,
        subtotalMinor: quote.quote.subtotalMinor,
        discountMinor: quote.quote.discountMinor,
        shippingMinor: quote.quote.shippingMinor,
        totalMinor: quote.quote.totalDueMinor,
      });
      setPayingProductId(null);
    } catch {
      showToast("下单失败，请稍后重试。");
      setPayingProductId(null);
    }
  }

  return (
    <div className={`assistant-column${paymentLinks.paymentLinks.length ? " assistant-column--with-links" : ""}`}>
      {/* 有支付短链时，在 Dock 上方并列展示短链列表 */}
      {paymentLinks.paymentLinks.length ? (
        <PaymentLinks
          paymentLinks={paymentLinks.paymentLinks}
          deletingPaymentLinkId={paymentLinks.deletingPaymentLinkId}
          onRemove={paymentLinks.removePaymentLink}
        />
      ) : null}
      <aside
        className={`assistant-dock${embedded ? " assistant-dock--embedded" : ""}`}
        aria-label="AI 购物助手"
      >
        <div className="assistant-dock__header">
          <div className="assistant-dock__title">
            <Bot size={18} />
            <strong>AI购物助手</strong>
          </div>
        </div>
        <div className="assistant-dock__body">
          {/* 搜索表单：提交时清空旧结果并触发新搜索 */}
          <form
            className="assistant-composer"
            onSubmit={(event) => {
              event.preventDefault();
              const nextQuery = query.trim();
              if (!nextQuery) return;
              void search.searchProducts(nextQuery);
            }}
          >
            <label className="sr-only" htmlFor="assistant-query">
              描述你想找的商品
            </label>
            <input
              id="assistant-query"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="例如：适合通勤的降噪耳机"
              maxLength={1000}
            />
            <button type="submit" aria-label="查找商品" disabled={search.state === "loading"}>
              <ArrowRight size={18} />
            </button>
          </form>

          {/* 搜索历史与结果数量提示 */}
          {search.history.length ? (
            <div className="assistant-history" aria-live="polite">
              {search.history.map((turn, index) => (
                <div className="assistant-history__turn" key={index}>
                  <p className="assistant-history__query">Q：{turn.query}</p>
                  <p className="assistant-history__summary">
                    A：{turn.summary || "正在理解..."}
                  </p>
                </div>
              ))}
              <span className="assistant-result-count">
                {search.state === "loading" && !search.products.length
                  ? "正在查询..."
                  : search.products.length
                    ? `相关商品 ${search.products.length} 件`
                    : search.state === "ready"
                      ? search.searchReply ? "助理提示" : "暂无相关商品"
                      : ""}
              </span>
            </div>
          ) : null}
          <div className="assistant-dock__results">
            {/* 初始引导态 */}
            {search.state === "idle" ? (
              <div className="assistant-empty assistant-empty--idle">
                <p>告诉我预算、场景或偏好，我会从商品里帮你筛选。</p>
                <div className="assistant-suggestions" aria-label="快捷查询">
                  {["通勤降噪耳机", "咖啡推荐"].map((suggestion) => (
                    <button
                      type="button"
                      key={suggestion}
                      onClick={() => setQuery(suggestion)}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {/* 加载 / 错误 / 空结果 / 商品列表 */}
            {search.state === "loading" && !search.products.length ? (
              <p className="assistant-empty">正在查询商品和库存...</p>
            ) : null}
            {search.state === "error" ? (
              <div className="assistant-empty">
                <p>助手暂时无法完成查询。</p>
                <button
                  className="button button--soft"
                  type="button"
                  onClick={() => void search.searchProducts(search.submittedQuery)}
                >
                  重试
                </button>
              </div>
            ) : null}
            {search.state === "ready" && !search.products.length ? (
              <p className="assistant-empty">{search.searchReply || "没有找到符合描述的商品，请换一种说法。"}</p>
            ) : null}
            {search.products.map((product) => (
              <div className="assistant-result" key={product.id}>
                <div className="assistant-result__content">
                  <div className="assistant-result__title-row">
                    <span className="assistant-result__title">{product.name}</span>
                    <button
                      type="button"
                      className="assistant-text-link"
                      onClick={() => void search.openDetail(product)}
                    >
                      详情
                    </button>
                  </div>
                  <div className="assistant-result__summary">
                    <div className="assistant-result__price-row">
                      <span className="assistant-result__price">
                        NT${product.price.toLocaleString()}
                      </span>
                      <span className="assistant-result__meta">
                        {product.stock ? `库存 ${product.stock}` : "暂时缺货"}
                      </span>
                    </div>
                    <label className="assistant-quantity">
                      数量
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={aiQuantity}
                        onChange={(event) =>
                          setAiQuantity(Math.max(1, Math.min(99, Number(event.target.value) || 1)))
                        }
                      />
                    </label>
                  </div>
                  {/* 加购 / 付款 / 生成短链操作区 */}
                  <div className="assistant-result__actions">
                    <button
                      type="button"
                      className="assistant-text-link assistant-result__add"
                      onClick={() => void addToCart(product)}
                      disabled={!product.stock || addingId === product.id}
                    >
                      {addingId === product.id
                        ? "加入中..."
                        : addedId === product.id
                          ? "已加入"
                          : "加入购物车"}
                    </button>
                    <button
                      type="button"
                      className="assistant-text-link"
                      onClick={() => void payForProduct(product)}
                      disabled={!product.stock || payingProductId !== null}
                    >
                      {payingProductId === product.id ? "处理中..." : "付款"}
                    </button>
                    <button
                      type="button"
                      className="assistant-text-link"
                      onClick={() => void paymentLinks.createPaymentLink(product)}
                      disabled={!product.stock || paymentLinks.creatingPaymentLinkId !== null}
                    >
                      {paymentLinks.creatingPaymentLinkId === product.id ? "生成中..." : "生成支付短链"}
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {/* 有下一页游标时显示「加载更多」 */}
            {search.nextCursor ? (
              <button
                className="assistant-more"
                type="button"
                disabled={search.state === "loading"}
                onClick={() => void search.searchProducts(search.submittedQuery, search.nextCursor ?? undefined)}
              >
                {search.state === "loading" ? "正在加载..." : "加载更多商品"}
              </button>
            ) : null}
          </div>

        </div>
      </aside>

      {/* 商品详情弹窗 */}
      {search.detailProduct ? (
        <ProductDetailDialog
          product={search.detailProduct}
          reviews={search.detailReviews}
          state={search.detailState}
          onClose={() => search.setDetailProduct(null)}
        />
      ) : null}

      {/* 下单结果弹窗 */}
      {orderReceipt ? (
        <OrderResultDialog
          receipt={orderReceipt}
          onClose={() => setOrderReceipt(null)}
          onViewOrders={() => {
            setOrderReceipt(null);
            router.push("/orders");
          }}
        />
      ) : null}
    </div>
  );
}
