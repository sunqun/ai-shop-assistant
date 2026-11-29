import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  reviews: vi.fn(),
  search: vi.fn(),
  reconcile: vi.fn(),
  quote: vi.fn(),
  submit: vi.fn(),
  link: vi.fn(),
}));

vi.mock("@/lib/mcp/tool-calls", () => ({
  callReadProductReviewsTool: calls.reviews,
  callCatalogSearchTool: calls.search,
  callAiReconcileCartTool: calls.reconcile,
  callAiQuoteCartTool: calls.quote,
  callAiSubmitOrderTool: calls.submit,
  callCreatePaymentLinkTool: calls.link,
}));

import { invokeAgentTool } from "@/lib/agent/tool-registry";

beforeEach(() => vi.resetAllMocks());

describe("Agent tool dispatch context", () => {
  it("reads reviews and searches without adding user context", async () => {
    const reviewInput = { productId: "product", pageSize: 20, cursor: "reviews-page" };
    const searchInput = {
      intent: { keywords: ["coffee"], inStockOnly: true },
      pageSize: 20,
      cursor: "catalog-page",
      includeAlternatives: true,
    };
    await invokeAgentTool("read_product_reviews", reviewInput);
    await invokeAgentTool("search_products", searchInput);
    expect(calls.reviews).toHaveBeenCalledExactlyOnceWith(reviewInput);
    expect(calls.search).toHaveBeenCalledExactlyOnceWith(searchInput);
  });

  it("preserves user, task, quote version and idempotency bindings for mutations", async () => {
    const context = { userid: "server-user" };
    const taskContext = { ...context, shoppingTaskId: "server-task" };
    const cart = { items: [{ id: "product", quantity: 3 }], idempotencyKey: "cart-key" };
    const order = { cartVersion: 2, quoteId: "quote", idempotencyKey: "order-key" };
    const link = { productId: "product", quantity: 3 };
    await invokeAgentTool("reconcile_cart", cart, context);
    await invokeAgentTool("quote_cart", { cartVersion: 2 }, taskContext);
    await invokeAgentTool("submit_order", order, context);
    await invokeAgentTool("create_payment_link", link, context);
    expect(calls.reconcile).toHaveBeenCalledExactlyOnceWith(cart, context);
    expect(calls.quote).toHaveBeenCalledExactlyOnceWith({ cartVersion: 2 }, taskContext);
    expect(calls.submit).toHaveBeenCalledExactlyOnceWith(order, context);
    expect(calls.link).toHaveBeenCalledExactlyOnceWith(link, context);
  });

  it("preserves failures and does not retry order submission", async () => {
    const failure = { ok: false, error: { code: "FORBIDDEN", message: "拒绝操作" } };
    calls.submit.mockResolvedValueOnce(failure);
    expect(await invokeAgentTool("submit_order", {
      cartVersion: 2, quoteId: "quote", idempotencyKey: "order-key",
    }, { userid: "server-user" })).toBe(failure);
    expect(calls.submit).toHaveBeenCalledTimes(1);
    expect(calls.reconcile).not.toHaveBeenCalled();
    expect(calls.quote).not.toHaveBeenCalled();
  });
});
