import type { DialogueContext } from "@/lib/intent/type";
import type { AssistantMessageDependencies } from "@/lib/ports/assistant-message";
import type { AssistantMessageInput } from "@/lib/application/assistant/dialogue-types";
import type { TaskRecord } from "@/lib/domain/shopping-tasks/types";
import type { ShoppingTask } from "@/lib/domain/shopping-tasks/types";

export type DialogueRuntime = {
  input: AssistantMessageInput;
  active: TaskRecord | null;
  activeTask: ShoppingTask | null;
  record: TaskRecord | null;
  task: ShoppingTask | null;
  state: DialogueContext;
};

export async function loadDialogueRuntime(input: AssistantMessageInput, shoppingTaskUseCases: AssistantMessageDependencies["tasks"]): Promise<DialogueRuntime> {
  const active = await shoppingTaskUseCases.getActive(input.userid);
  const record = input.taskId
    ? active?.taskId === input.taskId
      ? active
      : await shoppingTaskUseCases.get(input.userid, input.taskId)
    : active;
  const task = record ? shoppingTaskUseCases.toView(record) : null;
  return {
    input,
    active,
    activeTask: active ? shoppingTaskUseCases.toView(active) : null,
    record,
    task,
    state: {
      phase: task?.phase,
      dialogue: task?.dialogue,
      product: task?.product,
      reviewContext: task?.reviewAnalysis
        ? {
            productId: task.reviewAnalysis.productId,
            question: task.reviewAnalysis.question,
            complete: task.reviewAnalysis.complete,
            topics: [
              ...task.reviewAnalysis.positives,
              ...task.reviewAnalysis.negatives,
              ...task.reviewAnalysis.mixed,
            ].map((point) => point.topic),
          }
        : undefined,
    },
  };
}
