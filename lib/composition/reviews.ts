import "server-only";
import { createReviewAnalysisUseCase } from "@/lib/application/reviews/analyze-product-reviews";
import { reviewAnalysisAdapter } from "@/lib/infrastructure/reviews/review-analysis";

export const reviewAnalysisUseCase = createReviewAnalysisUseCase(reviewAnalysisAdapter);
