import { REVIEW_LEASE_MS } from "@/lib/reviews/types";
import {
  CANCELLABLE_PHASES,
  TERMINAL_PHASES,
  type ShoppingTask,
} from "@/lib/shop-task/shopping-task-types";
import type { TaskRecord } from "./types";

export function isOperationStale(task: TaskRecord): boolean {
  return (
    !!task.operationToken &&
    !!task.operationStartedAt &&
    Date.now() - Date.parse(task.operationStartedAt) > 120_000
  );
}

export function taskView(task: TaskRecord): ShoppingTask {
  const stale = isOperationStale(task);
  const { reviewProgress, ...publicData } = task.data;
  const reviewBusy = !!(
    reviewProgress?.operationToken &&
    reviewProgress.operationStartedAt &&
    Date.now() - Date.parse(reviewProgress.operationStartedAt) < REVIEW_LEASE_MS
  );
  return {
    ...publicData,
    taskId: task.taskId,
    query: task.query,
    phase: task.phase,
    revision: task.revision,
    commitAfter: task.commitAfter,
    canCancel: CANCELLABLE_PHASES.includes(task.phase),
    canConfirm:
      task.phase === "awaiting_confirmation" &&
      !!task.data.product &&
      !!task.data.quote &&
      !task.operationToken,
    canAdvance:
      !(task.data.reviewHold && task.phase === "ready_to_order") &&
      ((!task.operationToken && ["queued", "ready_to_order", "cancel_pending"].includes(task.phase)) ||
        (stale && !["committing", "reconciling_result"].includes(task.phase))),
    canRecover:
      task.phase === "reconciling_result" ||
      (task.phase === "committing" && stale),
    terminal: TERMINAL_PHASES.includes(task.phase),
    canResumeAfterReviews:
      !!task.data.reviewHold &&
      CANCELLABLE_PHASES.includes(task.phase) &&
      !reviewBusy,
  };
}
