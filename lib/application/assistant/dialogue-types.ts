import type { IntentRouting } from "@/lib/intent/type";
import type { ReviewAnalysisReport } from "@/lib/domain/reviews/types";
import type { ShoppingTask } from "@/lib/domain/shopping-tasks/types";

export type AssistantMessageResult = {
  reservation?: import("@/lib/domain/flash-sale/types").FlashSaleReservation;
  task?: ShoppingTask | null;
  reply?: string;
  routing: IntentRouting;
  resumeTask?: boolean;
  pauseTask?: boolean;
  reviewAnalysis?: ReviewAnalysisReport;
};

export type AssistantMessageInput = {
  userid: string;
  query: string;
  idempotencyKey: string;
  taskId?: string;
  quote?: { quoteId: string; cartVersion: number };
};
