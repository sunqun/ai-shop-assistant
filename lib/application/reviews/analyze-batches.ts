import { createHash } from "node:crypto";
import {
  groupsOfReviews,
  mergeReviewObservations,
  REVIEW_CHUNK_SIZE,
} from "@/lib/domain/reviews/rules";
import {
  completeReviewGroup,
  ReviewAnalysisError,
  validateReviewPage,
} from "@/lib/domain/reviews/progress";
import type { ReviewAnalysisProgress } from "@/lib/domain/reviews/types";
import type { ReviewAnalysisLLM, ReviewSnapshotReader } from "@/lib/ports/review-analysis";

export async function analyzeReviewBatches(
  reviews: ReviewSnapshotReader,
  llm: ReviewAnalysisLLM,
  productId: string,
  progress: ReviewAnalysisProgress,
  signal: AbortSignal,
  persist: () => Promise<void>,
): Promise<void> {
  while (true) {
    signal.throwIfAborted();
    const data = await reviews.read(productId, 50, progress.cursor ?? undefined).catch(() => {
      throw new ReviewAnalysisError("read_failed", "评论分页读取失败，可稍后继续分析。");
    });
    validateReviewPage(progress, productId, data);
    progress.snapshot = data.snapshot;
    progress.cursor ??= data.startCursor;
    progress.readCount = Math.min(
      data.snapshot.total,
      Math.max(progress.readCount, progress.analyzedCount + data.reviews.length),
    );
    await persist();
    for (const group of groupsOfReviews(data.reviews)) {
      signal.throwIfAborted();
      if (
        progress.pendingReview &&
        (progress.pendingReview.reviewId !== group[0].id ||
          progress.pendingReview.contentHash !==
            createHash("sha256").update(group[0].content).digest("hex"))
      )
        throw new ReviewAnalysisError("source_changed", "续读评论内容发生变化，请刷新分析。");
      const longReview =
        group.length === 1 && Array.from(group[0].content).length > REVIEW_CHUNK_SIZE
          ? group[0]
          : undefined;
      if (longReview) {
        const contentHash = createHash("sha256").update(longReview.content).digest("hex");
        if (
          progress.pendingReview &&
          (progress.pendingReview.reviewId !== longReview.id ||
            progress.pendingReview.contentHash !== contentHash)
        )
          throw new ReviewAnalysisError("source_changed", "续读评论内容发生变化，请刷新分析。");
        const pending = (progress.pendingReview ??= {
          reviewId: longReview.id,
          contentHash,
          nextOffset: 0,
          findings: [],
          droppedFindings: 0,
          rejectedEvidence: 0,
        });
        const characters = Array.from(longReview.content);
        while (pending.nextOffset < characters.length) {
          signal.throwIfAborted();
          const observations = await llm.analyzeBatch(
            [
              {
                ...longReview,
                content: characters
                  .slice(pending.nextOffset, pending.nextOffset + REVIEW_CHUNK_SIZE)
                  .join(""),
              },
            ],
            signal,
          );
          mergeReviewObservations(pending, observations.observations);
          pending.rejectedEvidence += observations.rejectedEvidence;
          pending.nextOffset = Math.min(characters.length, pending.nextOffset + REVIEW_CHUNK_SIZE);
          await persist();
        }
        mergeReviewObservations(
          progress,
          pending.findings.flatMap((finding) =>
            finding.citations.map((citation) => ({
              review: longReview,
              polarity: finding.polarity,
              topic: finding.topic,
              statement: finding.statement,
              evidence: citation.quote,
            })),
          ),
        );
        progress.rejectedEvidence += pending.rejectedEvidence;
        progress.droppedFindings += pending.droppedFindings;
        progress.pendingReview = undefined;
      } else {
        const observations = await llm.analyzeBatch(group, signal);
        mergeReviewObservations(progress, observations.observations);
        progress.rejectedEvidence += observations.rejectedEvidence;
      }
      completeReviewGroup(progress, group, data.cursorAfter);
      await persist();
    }
    if (data.nextCursor === null) {
      if (progress.analyzedCount !== data.snapshot.total)
        throw new ReviewAnalysisError(
          "source_changed",
          "实际分析条数与起始评论集合不一致，请刷新分析。",
        );
      const verify = await reviews
        .read(productId, 1, progress.cursor ?? undefined)
        .catch(() => null);
      if (!verify || verify.currentTotal !== data.snapshot.total || verify.reviews.length !== 0)
        throw new ReviewAnalysisError(
          "source_changed",
          "结束校验未能确认全部评论已覆盖，请刷新分析。",
        );
      validateReviewPage(progress, productId, verify);
      progress.status = progress.analyzedCount ? "complete" : "empty";
      progress.error = undefined;
      progress.errorCode = undefined;
      break;
    }
  }
}
