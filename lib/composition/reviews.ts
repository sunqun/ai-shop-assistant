import "server-only";
import { createReviewAnalysisService } from "@/lib/application/reviews/service";
import { createReviewSnapshotUseCase } from "@/lib/application/reviews/read-snapshot";
import { catalogRepository } from "@/lib/infrastructure/catalog/catalog-repository";
import { reviewAnalysisLLM } from "@/lib/infrastructure/llm/review-analysis";
import { reviewProgressRepository } from "@/lib/infrastructure/repositories/review-progress-repository";
import { reviewSnapshotRepository } from "@/lib/infrastructure/repositories/review-snapshot-repository";
import { transactions } from "@/lib/infrastructure/transaction";

export const reviewSnapshotUseCase = createReviewSnapshotUseCase(reviewSnapshotRepository);
export const reviewAnalysisUseCase = createReviewAnalysisService({
  progress: reviewProgressRepository,
  transactions,
  catalog: { getProduct: catalogRepository.get },
  reviews: reviewSnapshotRepository,
  llm: reviewAnalysisLLM,
});
