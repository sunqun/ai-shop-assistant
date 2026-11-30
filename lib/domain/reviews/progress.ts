import type { CatalogProduct, CatalogReview } from "@/lib/domain/catalog/types";
import {
  REVIEW_LEASE_MS,
  type ReviewAnalysisProgress,
  type ReviewSnapshotPage,
} from "@/lib/domain/reviews/types";

export class ReviewAnalysisError extends Error {
  constructor(
    public readonly code: NonNullable<ReviewAnalysisProgress["errorCode"]>,
    message: string,
  ) {
    super(message);
  }
}

export function acquireReviewAnalysis(
  previous: ReviewAnalysisProgress | undefined,
  product: Pick<CatalogProduct, "id" | "name">,
  input: { refresh?: boolean; question: string; token: string; analysisId: string; now: string },
): { outcome: "busy" | "reused" | "acquired"; progress: ReviewAnalysisProgress } {
  const sameProduct = previous?.productId === product.id;
  if (
    sameProduct &&
    previous.operationToken &&
    previous.operationStartedAt &&
    Date.parse(input.now) - Date.parse(previous.operationStartedAt) < REVIEW_LEASE_MS
  )
    return { outcome: "busy", progress: previous };
  if (
    !input.refresh &&
    sameProduct &&
    (["complete", "empty"].includes(previous.status) || previous.errorCode === "source_changed")
  )
    return { outcome: "reused", progress: previous };
  const progress: ReviewAnalysisProgress =
    !input.refresh && sameProduct
      ? {
          ...previous,
          operationToken: input.token,
          operationStartedAt: input.now,
          status: "running",
          error: undefined,
          errorCode: undefined,
          question: input.question,
        }
      : {
          version: 1,
          analysisId: input.analysisId,
          productId: product.id,
          productName: product.name,
          question: input.question,
          readCount: 0,
          analyzedCount: 0,
          ratingCounts: {},
          findings: [],
          droppedFindings: 0,
          rejectedEvidence: 0,
          status: "running",
          startedAt: input.now,
          updatedAt: input.now,
          operationToken: input.token,
          operationStartedAt: input.now,
        };
  return { outcome: "acquired", progress };
}

export function validateReviewPage(
  progress: ReviewAnalysisProgress,
  productId: string,
  page: ReviewSnapshotPage,
): void {
  if (
    page.snapshot.productId !== productId ||
    (progress.snapshot &&
      (page.snapshot.maxReviewId !== progress.snapshot.maxReviewId ||
        page.snapshot.total !== progress.snapshot.total ||
        page.snapshot.asOf !== progress.snapshot.asOf)) ||
    page.currentTotal !== page.snapshot.total
  )
    throw new ReviewAnalysisError(
      "source_changed",
      "分析期间评论集合发生变化，请刷新分析；当前结果不能视为完整覆盖。",
    );
  let previousId = progress.lastReviewId
    ? BigInt(progress.lastReviewId)
    : BigInt(page.snapshot.maxReviewId) + BigInt(1);
  for (const review of page.reviews) {
    if (
      !/^\d{1,20}$/u.test(review.id) ||
      BigInt(review.id) >= previousId ||
      !page.cursorAfter[review.id]
    )
      throw new ReviewAnalysisError("read_failed", "评论分页顺序异常，已停止分析以避免重复统计。");
    previousId = BigInt(review.id);
  }
}

export function completeReviewGroup(
  progress: ReviewAnalysisProgress,
  group: CatalogReview[],
  cursorAfter: Record<string, string>,
): void {
  for (const review of group) {
    const rating =
      Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5
        ? String(review.rating)
        : "unrated";
    progress.ratingCounts[rating] = (progress.ratingCounts[rating] ?? 0) + 1;
  }
  progress.analyzedCount += group.length;
  const last = group[group.length - 1];
  progress.cursor = cursorAfter[last.id];
  progress.lastReviewId = last.id;
}

export function failReviewAnalysis(
  progress: ReviewAnalysisProgress,
  error: unknown,
  deadline: boolean,
): void {
  progress.status = "partial";
  progress.errorCode =
    error instanceof ReviewAnalysisError ? error.code : deadline ? "deadline" : "model_failed";
  progress.error =
    error instanceof ReviewAnalysisError
      ? error.message
      : deadline
        ? "本次处理时间已到，尚未完成全部评论分析；可继续读取剩余评论。"
        : "评论分析暂时中断，已保留确认完成的批次，可继续分析。";
}
