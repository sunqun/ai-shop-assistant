import { analyzeCurrentProductReviews } from "@/lib/reviews/analysis-service";
import type { ReviewAnalysisPort } from "@/lib/ports/review-analysis";
import type { ReviewAnalysisReport } from "@/lib/reviews/types";
import type { ShoppingTask } from "@/lib/shop-task/shopping-task-types";

export type ReviewAnalysisResult = {
  task: ShoppingTask;
  report: ReviewAnalysisReport;
  busy: boolean;
};

export const reviewAnalysisAdapter: ReviewAnalysisPort<ReviewAnalysisResult> = {
  analyze: (input) => analyzeCurrentProductReviews(input),
};
