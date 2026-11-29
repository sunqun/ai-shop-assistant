import type { CatalogProduct } from "@/lib/catalog";
import type { QuoteToolOutput } from "@/lib/mcp/types";
import type { ShoppingTaskData } from "@/lib/shop-task/shopping-task-types";

export type ShoppingPreparationControl = {
  shoppingTaskId: string;
  signal: AbortSignal;
  beforeTool: (phase?: "searching" | "selecting" | "reconciling" | "quoting") => Promise<void>;
  onProgress: (data: ShoppingTaskData) => Promise<void>;
  cartIdempotencyKey: string;
};

export type ShoppingFinal = {
  status: "ready_for_confirmation" | "needs_clarification" | "failed";
  message: string;
  product?: CatalogProduct;
  quantity?: number;
  quote?: QuoteToolOutput;
};

export type ShoppingPreparationState = {
  candidates: CatalogProduct[];
  selected?: CatalogProduct;
  requestedQuantity: number;
  cartVersion?: number;
  quote?: QuoteToolOutput;
  cartResult?: unknown;
};
