import type { ReviewAnalysisInput, ReviewAnalysisPort } from "@/lib/ports/review-analysis";

export function createReviewAnalysisUseCase<TResult>(port: ReviewAnalysisPort<TResult>) {
  return {
    analyze(input: ReviewAnalysisInput) {
      return port.analyze(input);
    },
  };
}
