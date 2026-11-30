import type { CatalogProduct } from "@/lib/domain/catalog/types";
import type { TaskQuoteSnapshot } from "@/lib/domain/shopping-tasks/types";
import type { ShoppingTaskData } from "@/lib/domain/shopping-tasks/types";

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
  quote?: TaskQuoteSnapshot;
};

export type ShoppingPreparationState = {
  candidates: CatalogProduct[];
  selected?: CatalogProduct;
  requestedQuantity: number;
  cartVersion?: number;
  quote?: TaskQuoteSnapshot;
  cartResult?: unknown;
};
