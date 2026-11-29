import "server-only";
import { createReviewAnalysisService } from "@/lib/application/reviews/service";
import { createReviewSnapshotUseCase } from "@/lib/application/reviews/read-snapshot";
import { productRepository } from "@/lib/infrastructure/repositories/product-repository";
import { reviewAnalysisLLM } from "@/lib/infrastructure/llm/review-analysis";
import { reviewProgressRepository } from "@/lib/infrastructure/repositories/review-progress-repository";
import { reviewRepository } from "@/lib/infrastructure/repositories/review-repository";
import { transactions } from "@/lib/infrastructure/transaction";
import { commerceRuntime } from "@/lib/infrastructure/commerce-runtime";

export const reviewSnapshotUseCase = createReviewSnapshotUseCase(reviewRepository);
export const reviewAnalysisUseCase = createReviewAnalysisService({
  progress: reviewProgressRepository,
  transactions,
  catalog: { getProduct: productRepository.get },
  reviews: reviewRepository,
  llm: reviewAnalysisLLM,
  runtime: commerceRuntime,
});
