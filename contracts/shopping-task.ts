import type { CatalogProduct, ProductDifference } from "./catalog-domain";
import type { DialogueSnapshot } from "./intent";
import type { ReviewAnalysisReport } from "./reviews";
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
  reviewAnalysis?: ReviewAnalysisReport;
  reviewHold?: boolean;
};

export type ShoppingTask = ShoppingTaskData & {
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
}
