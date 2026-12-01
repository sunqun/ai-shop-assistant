import type { IntentRouting } from "@/contracts/intent";
import type { ReviewAnalysisReport } from "@/contracts/reviews";
import type { ShoppingTask } from "@/contracts/shopping-task";

export type AssistantMessageResult = {
  reservation?: import("@/contracts/flash-sale").FlashSaleReservation;
  task?: ShoppingTask | null;
  reply?: string;
  routing: IntentRouting;
  resumeTask?: boolean;
  pauseTask?: boolean;
  reviewAnalysis?: ReviewAnalysisReport;
};

