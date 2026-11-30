import {
  callAiQuoteCartTool,
  callAiReconcileCartTool,
  callAiSubmitOrderTool,
  callCatalogSearchTool,
  callCreatePaymentLinkTool,
  callReadProductReviewsTool,
} from "@/lib/mcp/tool-calls";
import type {
  CartToolOutput,
  CatalogSearchToolInput,
  CatalogSearchToolOutput,
  CreatePaymentLinkToolInput,
  CreatePaymentLinkToolOutput,
  McpToolResult,
  OrderToolOutput,
  ProductReviewsToolInput,
  ProductReviewsToolOutput,
  QuoteCartToolInput,
  QuoteToolOutput,
  ReconcileCartToolInput,
  SubmitOrderToolInput,
} from "@/lib/mcp/types";

export const agentToolRegistry = {
  read_product_reviews: (
    input: ProductReviewsToolInput
  ): Promise<McpToolResult<ProductReviewsToolOutput>> => callReadProductReviewsTool(input),
  search_products: (
    input: CatalogSearchToolInput
  ): Promise<McpToolResult<CatalogSearchToolOutput>> => callCatalogSearchTool(input),
  reconcile_cart: (
    input: ReconcileCartToolInput,
    context: { userid: string }
  ): Promise<McpToolResult<CartToolOutput>> => callAiReconcileCartTool(input, context),
  quote_cart: (
    input: QuoteCartToolInput,
    context: { userid: string; shoppingTaskId?: string }
  ): Promise<McpToolResult<QuoteToolOutput>> => callAiQuoteCartTool(input, context),
  submit_order: (
    input: SubmitOrderToolInput,
    context: { userid: string }
  ): Promise<McpToolResult<OrderToolOutput>> => callAiSubmitOrderTool(input, context),
  create_payment_link: (
    input: CreatePaymentLinkToolInput,
    context: { userid: string }
  ): Promise<McpToolResult<CreatePaymentLinkToolOutput>> =>
    callCreatePaymentLinkTool(input, context),
} as const;

export type AgentToolName = keyof typeof agentToolRegistry;
export type AgentToolInput =
  | CatalogSearchToolInput
  | ReconcileCartToolInput
  | QuoteCartToolInput
  | SubmitOrderToolInput
  | CreatePaymentLinkToolInput
  | ProductReviewsToolInput;
export type AgentToolOutput =
  | CatalogSearchToolOutput
  | CartToolOutput
  | QuoteToolOutput
  | OrderToolOutput
  | CreatePaymentLinkToolOutput
  | ProductReviewsToolOutput;
