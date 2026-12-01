import type { AssistantMessageInput, AssistantMessageResult } from "@/lib/application/assistant/dialogue-types";
import type { AssistantSearchDependencies } from "@/lib/ports/assistant-search";
import type { ShoppingTaskPersistence } from "@/lib/ports/repositories/shopping-task-repository";
import type { ReviewAnalysisInput, ReviewAnalysisResult } from "@/lib/ports/review-analysis";
import type { DialogueSnapshot } from "@/lib/intent/type";
import type { ShoppingTask } from "@/lib/domain/shopping-tasks/types";
export type { AssistantMessageInput };
export type AssistantMessageDependencies = {
  flashSale?: { create(input: { userid: string; query: string; idempotencyKey: string }): Promise<import("@/lib/domain/flash-sale/types").FlashSaleReservation> };
  tasks: Omit<ShoppingTaskPersistence, "create"> & {
    create(input: { userid: string; query: string; idempotencyKey: string; dialogue?: DialogueSnapshot }): Promise<ShoppingTask>;
    act(userid: string, taskId: string, action: import("@/lib/domain/shopping-tasks/action-transition").ShoppingTaskAction, confirmation?: { cartVersion: number; quoteId: string }): Promise<ShoppingTask>;
  };
  reviews: { analyze(input: ReviewAnalysisInput): Promise<ReviewAnalysisResult> };
  resolveIntent: AssistantSearchDependencies["resolveIntent"];
};
export type AssistantMessagePort<TMessageResult = AssistantMessageResult> = { handle(input: AssistantMessageInput): Promise<TMessageResult> };
