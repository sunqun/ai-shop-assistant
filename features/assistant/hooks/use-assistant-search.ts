import { useState } from "react";
import { searchProductsRequest } from "../client/api";
import { getProductDetailRequest } from "@/features/catalog/client/api";
import type { AgentProduct, AgentReview } from "../types";

export function useAssistantSearch() {
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [searchReply, setSearchReply] = useState("");
  const [products, setProducts] = useState<AgentProduct[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [history, setHistory] = useState<Array<{ query: string; summary: string }>>([]);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [detailProduct, setDetailProduct] = useState<AgentProduct | null>(null);
  const [detailReviews, setDetailReviews] = useState<AgentReview[]>([]);
  const [detailState, setDetailState] = useState<"loading" | "ready" | "error">("loading");

  async function searchProducts(searchQuery: string, cursor?: string) {
    const normalizedQuery = searchQuery.trim();
    if (!normalizedQuery) return;
    if (!cursor) {
      setProducts([]);
      setNextCursor(null);
    }
    setState("loading");
    setSearchReply("");
    const result = await searchProductsRequest(normalizedQuery, cursor, sessionId ?? undefined);
    if (!result.success) {
      setState("error");
      return;
    }
    const data = result.data;
    setSearchReply(data.reply ?? "");
    if (data.sessionId) setSessionId(data.sessionId);
    setProducts((current) => cursor ? [...current, ...(data.products ?? [])] : (data.products ?? []));
    setNextCursor(data.nextCursor ?? null);
    setSubmittedQuery(normalizedQuery);
    if (!cursor) {
      setHistory((current) => [...current, { query: normalizedQuery, summary: data.intentSummary ?? "" }]);
    }
    setState("ready");
  }

  async function openDetail(product: AgentProduct) {
    setDetailProduct(product);
    setDetailReviews([]);
    setDetailState("loading");
    const result = await getProductDetailRequest(product.id);
    if (!result.success) {
      setDetailState("error");
      return;
    }
    setDetailProduct(result.data.product ?? product);
    setDetailReviews(Array.isArray(result.data.reviews) ? result.data.reviews : []);
    setDetailState("ready");
  }

  async function refreshProductAfterOrder(productId: string): Promise<boolean> {
    const result = await getProductDetailRequest(productId);
    if (!result.success || !result.data.product) return false;
    setProducts((current) => current.map((item) => item.id === productId ? result.data.product : item));
    setDetailProduct((current) => current?.id === productId ? result.data.product : current);
    return true;
  }

  return {
    submittedQuery,
    searchReply,
    products,
    nextCursor,
    history,
    state,
    detailProduct,
    detailReviews,
    detailState,
    searchProducts,
    openDetail,
    refreshProductAfterOrder,
    setProducts,
    setNextCursor,
    setDetailProduct,
  };
}
