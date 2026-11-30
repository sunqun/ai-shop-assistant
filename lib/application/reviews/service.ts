import { analyzeReviewBatches } from "@/lib/application/reviews/analyze-batches";
import { acquireReviewAnalysis, failReviewAnalysis } from "@/lib/domain/reviews/progress";
import { ShoppingTaskError } from "@/lib/domain/shopping-tasks/errors";
import { taskView } from "@/lib/domain/shopping-tasks/state-machine";
import { CANCELLABLE_PHASES, type TaskRecord } from "@/lib/domain/shopping-tasks/types";
import {
  answerCitations,
  buildReviewReport,
  reviewQuestionContext,
} from "@/lib/domain/reviews/rules";
import type { ReviewAnalysisProgress } from "@/lib/domain/reviews/types";
import type {
  ReviewAnalysisDependencies,
  ReviewAnalysisInput,
  ReviewAnalysisResult,
} from "@/lib/ports/review-analysis";

class ReviewLeaseLost extends Error {}
class ProgressWriteError extends Error {
  constructor(public readonly cause: unknown) {
    super("Review progress persistence failed");
  }
}

export function createReviewAnalysisService(dependencies: ReviewAnalysisDependencies) {
  const updateProgress = (userid: string, taskId: string, mutate: (task: TaskRecord) => void) =>
    dependencies.transactions.run(async (context) => {
      const current = await dependencies.progress.getForUpdate(context, userid, taskId);
      mutate(current);
      await dependencies.progress.save(context, current);
      return current;
    });
  async function analyzeCurrentProductReviews(
    input: ReviewAnalysisInput,
  ): Promise<ReviewAnalysisResult> {
    const record = await dependencies.progress.get(input.userid, input.taskId);
    if (!record.data.product)
      throw new ShoppingTaskError("REVIEW_PRODUCT_REQUIRED", "请先确定当前商品，再分析评论。");
    const product = await dependencies.catalog.getProduct(record.data.product.id);
    if (!product) throw new ShoppingTaskError("PRODUCT_NOT_FOUND", "当前商品已不存在。");
    const token = dependencies.runtime.id();
    let acquired = false,
      reused = false,
      busy = false;
    const initial = await updateProgress(input.userid, input.taskId, (current) => {
      if (current.data.product?.id !== product.id)
        throw new ShoppingTaskError("REVIEW_PRODUCT_CHANGED", "当前商品已变化，请重新确认商品。");
      if (CANCELLABLE_PHASES.includes(current.phase)) current.data.reviewHold = true;
      const lease = acquireReviewAnalysis(current.data.reviewProgress, product, {
        ...input,
        token,
        analysisId: dependencies.runtime.id(),
        now: new Date(dependencies.runtime.now()).toISOString(),
      });
      acquired = lease.outcome === "acquired";
      reused = lease.outcome === "reused";
      busy = lease.outcome === "busy";
      if (acquired) {
        current.data.reviewProgress = lease.progress;
        current.data.reviewAnalysis = buildReviewReport(lease.progress, input.question);
      }
    });
    let progress = JSON.parse(
      JSON.stringify(initial.data.reviewProgress!),
    ) as ReviewAnalysisProgress;
    if (!progress) throw new Error("Review analysis state missing");
    const started = dependencies.runtime.now();
    const signal = AbortSignal.timeout(70000);
    const persist = async () => {
      progress.updatedAt = new Date(dependencies.runtime.now()).toISOString();
      progress.operationStartedAt = progress.updatedAt;
      await updateProgress(input.userid, input.taskId, (current) => {
        if (current.data.reviewProgress?.operationToken !== token) {
          throw new ReviewLeaseLost("Review analysis lease lost");
        }
        current.data.reviewProgress = JSON.parse(
          JSON.stringify(progress),
        ) as ReviewAnalysisProgress;
        current.data.reviewAnalysis = buildReviewReport(progress, input.question);
      }).catch((error: unknown) => {
        if (error instanceof ReviewLeaseLost) throw error;
        throw new ProgressWriteError(error);
      });
    };
    if (acquired) {
      try {
        await analyzeReviewBatches(
          dependencies.reviews,
          dependencies.llm,
          product.id,
          progress,
          signal,
          persist,
          dependencies.runtime.hash,
        );
      } catch (error) {
        if (error instanceof ProgressWriteError) throw error.cause;
        if (!(error instanceof ReviewLeaseLost))
          failReviewAnalysis(progress, error, signal.aborted);
      }
      progress.operationToken = null;
      progress.operationStartedAt = null;
      progress.updatedAt = new Date(dependencies.runtime.now()).toISOString();
      await updateProgress(input.userid, input.taskId, (current) => {
        if (current.data.reviewProgress?.operationToken !== token) return;
        current.data.reviewProgress = progress;
        current.data.reviewAnalysis = buildReviewReport(progress, input.question);
      });
    }
    const latest = await dependencies.progress.get(input.userid, input.taskId);
    progress = latest.data.reviewProgress ?? progress;
    busy ||= !!progress.operationToken;
    let report = buildReviewReport(progress, input.question, reused);
    if (busy)
      report = {
        ...report,
        limitations: ["该商品已有评论分析正在执行，请稍后再查询或继续。", ...report.limitations],
      };
    if (!busy && progress.findings.length && (reused || dependencies.runtime.now() - started < 65000)) {
      const context = reviewQuestionContext(progress, input.question, latest.data.dialogue?.intent);
      const answer = await dependencies.llm.answer(context);
      const citations = answer && answerCitations(context, answer.findingKeys);
      if (answer && citations)
        report = { ...report, answer: answer.answer, answerCitations: citations };
    }
    if (!busy)
      await updateProgress(input.userid, input.taskId, (current) => {
        if (
          current.data.reviewProgress?.analysisId === progress.analysisId &&
          current.data.reviewProgress.updatedAt === progress.updatedAt &&
          !current.data.reviewProgress.operationToken
        )
          current.data.reviewAnalysis = report;
      });
    const finalTask = await dependencies.progress.get(input.userid, input.taskId);
    if (
      finalTask.data.reviewProgress?.analysisId !== progress.analysisId ||
      finalTask.data.reviewProgress.updatedAt !== progress.updatedAt
    ) {
      report =
        finalTask.data.reviewAnalysis ??
        buildReviewReport(finalTask.data.reviewProgress!, input.question);
      busy = !!finalTask.data.reviewProgress?.operationToken;
    }
    return { task: taskView(finalTask), report, busy };
  }

  return { analyze: analyzeCurrentProductReviews };
}
