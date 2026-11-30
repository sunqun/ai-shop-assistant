import type { IntentRouting } from "@/contracts/intent";
import type { ReviewAnalysisReport } from "@/contracts/reviews";
import type { ShoppingTask } from "@/contracts/shopping-task";

export type AssistantMessageResult = {
  task?: ShoppingTask | null;
  reply?: string;
  routing: IntentRouting;
  resumeTask?: boolean;
  pauseTask?: boolean;
  reviewAnalysis?: ReviewAnalysisReport;
};

