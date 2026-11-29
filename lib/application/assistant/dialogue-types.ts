import type { IntentRouting } from "@/lib/intent/type";
import type { ReviewAnalysisReport } from "@/lib/reviews/types";
import type { ShoppingTask } from "@/lib/shop-task/shopping-task-types";

export type AssistantMessageResult = {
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
