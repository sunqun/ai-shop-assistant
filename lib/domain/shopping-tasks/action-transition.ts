import { REVIEW_LEASE_MS } from "@/lib/domain/reviews/types";
import { CANCELLABLE_PHASES, TERMINAL_PHASES } from "@/lib/domain/shopping-tasks/types";
import { ShoppingTaskError } from "@/lib/domain/shopping-tasks/errors";
import type { TaskRecord } from "@/lib/domain/shopping-tasks/types";

export type ShoppingTaskAction =
  "advance" | "cancel" | "confirm" | "retry-link" | "recover" | "resume-after-reviews";
export type ShoppingTaskOperation = "prepare" | "commit" | "cancel" | null;

function release(task: TaskRecord): void {
  task.operationToken = null;
  task.operationStartedAt = null;
}

export function applyShoppingTaskTransition(input: {
  current: TaskRecord;
  action: ShoppingTaskAction;
  token: string;
  submissionDelayMs: number;
  confirmation?: { cartVersion: number; quoteId: string };
  isOperationStale: (task: TaskRecord) => boolean;
  now: number;
}): ShoppingTaskOperation {
  const { current, action, token, submissionDelayMs, confirmation, isOperationStale, now } = input;
  if (action === "resume-after-reviews") {
    if (!current.data.reviewHold || !CANCELLABLE_PHASES.includes(current.phase)) return null;
    const progress = current.data.reviewProgress;
    if (
      progress?.operationToken &&
      progress.operationStartedAt &&
      now - Date.parse(progress.operationStartedAt) < REVIEW_LEASE_MS
    )
      throw new ShoppingTaskError(
        "REVIEWS_STILL_RUNNING",
        "评论分析仍在处理中，完成后可继续自动流程。"
      );
    current.data.reviewHold = false;
    if (progress) {
      progress.operationToken = null;
      progress.operationStartedAt = null;
    }
    if (current.phase === "ready_to_order")
      current.commitAfter = new Date(now + submissionDelayMs).toISOString();
    return null;
  }
  if (action === "cancel") {
    if (
      [
        "cancel_pending",
        "link_creating",
        "canceled",
        "canceled_no_product",
        "canceled_link_failed",
      ].includes(current.phase)
    )
      return null;
    if (!CANCELLABLE_PHASES.includes(current.phase))
      throw new ShoppingTaskError(
        "TASK_NOT_CANCELLABLE",
        "已进入创建订单阶段或任务已结束，无法取消。"
      );
    current.phase = "cancel_pending";
    return current.operationToken ? null : "cancel";
  }
  if (action === "retry-link") {
    if (current.phase === "canceled" || current.phase === "link_creating") return null;
    if (current.phase !== "canceled_link_failed")
      throw new ShoppingTaskError("TASK_NOT_RETRYABLE", "当前任务无需重试生成短链。");
    current.phase = "cancel_pending";
    return "cancel";
  }
  if (TERMINAL_PHASES.includes(current.phase)) return null;
  if (current.operationToken) {
    if (!isOperationStale(current)) return null;
    if (["committing", "reconciling_result"].includes(current.phase)) {
      if (action !== "recover") return null;
    } else if (current.phase === "link_creating") {
      current.phase = "cancel_pending";
    } else if (current.phase !== "cancel_pending") {
      current.phase = "failed";
      current.data.error = "任务执行已中断，请重新发起。此任务未进入创建订单阶段。";
      release(current);
      return null;
    }
    release(current);
  }
  if (current.phase === "cancel_pending") return "cancel";
  let operation: ShoppingTaskOperation = null;
  if (current.phase === "queued" && action === "advance") {
    operation = "prepare";
    current.phase = "searching";
  } else if (action === "confirm" && current.phase === "awaiting_confirmation") {
    const quote = current.data.quote?.quote;
    if (
      !quote ||
      !current.data.product ||
      confirmation?.quoteId !== quote.quoteId ||
      confirmation?.cartVersion !== quote.cartVersion
    )
      throw new ShoppingTaskError("QUOTE_MISMATCH", "确认信息与任务报价不一致，请刷新后重试。");
    current.data.acceptedQuote = {
      quoteId: quote.quoteId,
      cartVersion: quote.cartVersion,
      productId: current.data.product.id,
      quantity: current.data.quantity ?? 1,
      differences: current.data.differences ?? [],
      acceptedAt: new Date(now).toISOString(),
    };
    operation = "commit";
  } else if (current.phase === "ready_to_order" && action === "advance") {
    if (current.data.differences?.length) {
      current.phase = "awaiting_confirmation";
      current.commitAfter = null;
      return null;
    }
    if (
      current.data.reviewHold ||
      !current.commitAfter ||
      now < Date.parse(current.commitAfter)
    )
      return null;
    operation = "commit";
  } else if (action === "recover" && ["committing", "reconciling_result"].includes(current.phase)) {
    operation = "commit";
  } else return null;
  if (operation === "commit") {
    const differences = current.data.differences ?? [];
    if (differences.length) {
      const accepted = current.data.acceptedQuote;
      const quote = current.data.quote?.quote;
      const sameDifferences =
        !!accepted &&
        accepted.differences.length === differences.length &&
        differences.every((difference, index) => {
          const previous = accepted.differences[index];
          return (
            previous.requirement === difference.requirement &&
            previous.actual === difference.actual &&
            previous.status === difference.status
          );
        });
      if (
        !accepted ||
        !quote ||
        accepted.quoteId !== quote.quoteId ||
        accepted.cartVersion !== quote.cartVersion ||
        accepted.productId !== current.data.product?.id ||
        accepted.quantity !== (current.data.quantity ?? 1) ||
        !sameDifferences
      )
        throw new ShoppingTaskError(
          "DIFFERENCE_ACCEPTANCE_REQUIRED",
          "当前商品、差异或报价与已确认内容不一致，请重新核对。"
        );
    }
    current.phase = "committing";
  }
  current.operationToken = token;
  current.operationStartedAt = new Date().toISOString();
  return operation;
}
