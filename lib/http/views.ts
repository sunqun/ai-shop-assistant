import type { ShoppingTask } from "@/lib/domain/shopping-tasks/types";
import type { ShoppingTask as ShoppingTaskDto } from "@/contracts/shopping-task";
import type { AssistantMessageResult } from "@/lib/application/assistant/dialogue-types";
import type { AssistantMessageResult as AssistantMessageDto } from "@/contracts/assistant";
import { toFlashSaleDto } from "./flash-sale";
export function toTaskDto(task: ShoppingTask): ShoppingTaskDto {
  return {
    taskId:task.taskId, query:task.query, phase:task.phase, revision:task.revision, commitAfter:task.commitAfter,
    canCancel:task.canCancel, canConfirm:task.canConfirm, canAdvance:task.canAdvance, canRecover:task.canRecover,
    terminal:task.terminal, canResumeAfterReviews:task.canResumeAfterReviews,
    differences:task.differences, acceptedQuote:task.acceptedQuote, product:task.product, quantity:task.quantity,
    quote:task.quote, order:task.order, link:task.link, error:task.error, errorCode:task.errorCode,
    clarification:task.clarification, dialogue:task.dialogue, reviewAnalysis:task.reviewAnalysis, reviewHold:task.reviewHold,
  };
}
export function toAssistantMessageDto(result: AssistantMessageResult): AssistantMessageDto {
  return { ...result, task: result.task ? toTaskDto(result.task) : result.task,
    reservation: result.reservation ? toFlashSaleDto(result.reservation) : undefined };
}
