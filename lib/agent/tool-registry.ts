import { agentToolRegistry } from "@/lib/agent/tool-adapters";
import type { AgentToolInput, AgentToolName, AgentToolOutput } from "@/lib/agent/tool-adapters";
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

export { agentToolRegistry } from "@/lib/agent/tool-adapters";
export type { AgentToolInput, AgentToolName, AgentToolOutput } from "@/lib/agent/tool-adapters";

export async function invokeAgentTool(
  name: "read_product_reviews",
  input: ProductReviewsToolInput
): Promise<McpToolResult<ProductReviewsToolOutput>>;
export async function invokeAgentTool(
  name: "search_products",
  input: CatalogSearchToolInput
): Promise<McpToolResult<CatalogSearchToolOutput>>;
export async function invokeAgentTool(
  name: "reconcile_cart",
  input: ReconcileCartToolInput,
  context: { userid: string }
): Promise<McpToolResult<CartToolOutput>>;
export async function invokeAgentTool(
  name: "quote_cart",
  input: QuoteCartToolInput,
  context: { userid: string; shoppingTaskId?: string }
): Promise<McpToolResult<QuoteToolOutput>>;
export async function invokeAgentTool(
  name: "submit_order",
  input: SubmitOrderToolInput,
  context: { userid: string }
): Promise<McpToolResult<OrderToolOutput>>;
export async function invokeAgentTool(
  name: "create_payment_link",
  input: CreatePaymentLinkToolInput,
  context: { userid: string }
): Promise<McpToolResult<CreatePaymentLinkToolOutput>>;

export async function invokeAgentTool(
  name: AgentToolName,
  input: AgentToolInput,
  context?: { userid: string; shoppingTaskId?: string }
): Promise<McpToolResult<AgentToolOutput>> {
  if (
    name === "submit_order" ||
    name === "reconcile_cart" ||
    name === "quote_cart" ||
    name === "create_payment_link"
  ) {
    return agentToolRegistry[name](
      input as never,
      context as { userid: string; shoppingTaskId?: string }
    ) as Promise<McpToolResult<AgentToolOutput>>;
  }
  return agentToolRegistry[name](input as never) as Promise<McpToolResult<AgentToolOutput>>;
}
