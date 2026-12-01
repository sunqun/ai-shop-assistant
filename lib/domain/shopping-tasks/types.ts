import type { CatalogProduct, ProductDifference } from "@/lib/domain/catalog/types";
import type { DialogueSnapshot } from "@/lib/domain/assistant/types";
import type { ReviewAnalysisProgress, ReviewAnalysisReport } from "@/lib/domain/reviews/types";

export type TaskQuoteSnapshot = {
  quote: {
    quoteId: string;
    cartId: string;
    cartVersion: number;
    currency: "TWD";
    subtotalMinor: number;
    discountMinor: number;
    shippingMinor: number;
    totalDueMinor: number;
    promotion: string;
    label: string;
    ruleVersion: string;
    expiresAt: string;
  };
  appliedRules: string[];
};

export type TaskOrderSnapshot = {
  orderGroupId: string;
  source: "AI";
  orders: Array<{ orderId: string }>;
  audit: { provenance: "assistant"; userId: string };
};

export type ShoppingPhase =
  | "flash_sale"
  | "queued" | "searching" | "selecting" | "reconciling" | "quoting"
  | "awaiting_confirmation" | "ready_to_order" | "committing"
  | "cancel_pending" | "link_creating" | "ordered" | "canceled"
  | "canceled_no_product" | "canceled_link_failed" | "failed"
  | "needs_clarification" | "reconciling_result";

export type ShoppingTaskData = {
  differences?: ProductDifference[];
  acceptedQuote?: {
    quoteId: string;
    cartVersion: number;
    productId: string;
    quantity: number;
    differences: ProductDifference[];
    acceptedAt: string;
  };
  product?: CatalogProduct;
  quantity?: number;
  quote?: TaskQuoteSnapshot;
  order?: TaskOrderSnapshot;
  link?: { urlToken: string };
  error?: string;
  errorCode?: string;
  clarification?: string;
  dialogue?: DialogueSnapshot;
  reviewProgress?: ReviewAnalysisProgress;
  reviewAnalysis?: ReviewAnalysisReport;
  reviewHold?: boolean;
};

export type ShoppingTask = Omit<ShoppingTaskData, "reviewProgress"> & {
  taskId: string;
  query: string;
  phase: ShoppingPhase;
  revision: number;
  commitAfter: string | null;
  canCancel: boolean;
  canConfirm: boolean;
  canAdvance: boolean;
  canRecover: boolean;
  terminal: boolean;
  canResumeAfterReviews?: boolean;
};

export type TaskRecord = {
  taskId: string;
  userid: string;
  query: string;
  phase: ShoppingPhase;
  revision: number;
  data: ShoppingTaskData;
  commitAfter: string | null;
  operationToken: string | null;
  operationStartedAt: string | null;
  activeUser: string | null;
};

export const CANCELLABLE_PHASES: readonly ShoppingPhase[] = [
  "queued", "searching", "selecting", "reconciling", "quoting",
  "awaiting_confirmation", "ready_to_order",
];

export const TERMINAL_PHASES: readonly ShoppingPhase[] = [
  "flash_sale",
  "ordered", "canceled", "canceled_no_product", "canceled_link_failed",
  "failed", "needs_clarification",
];
