import type { IntentRouting, SearchResolution } from "@/lib/intent/type";
import type { AssistantMessageResult } from "@/lib/application/assistant/dialogue-types";
import type { AssistantMessageDependencies } from "@/lib/ports/assistant-message";
import { SHOPPING_PHASE_LABELS } from "@/lib/common/shopping-phase-labels";
import { CANCELLABLE_PHASES } from "@/lib/domain/shopping-tasks/types";
import type { DialogueRuntime } from "@/lib/application/assistant/dialogue-context";

export function createDialogueActions(runtime: DialogueRuntime, dependencies: AssistantMessageDependencies) {
  const { tasks: shoppingTaskUseCases, reviews: reviewAnalysisUseCase } = dependencies;
  const { input, active, record, task } = runtime;
  const message = (reply: string, routing: IntentRouting): AssistantMessageResult => ({
    task,
    reply,
    routing,
  });

  const status = async (routing: IntentRouting): Promise<AssistantMessageResult> => {
    const latest = record
      ? shoppingTaskUseCases.toView(await shoppingTaskUseCases.get(input.userid, record.taskId))
      : null;
    return {
      task: latest,
      reply: latest
        ? `${SHOPPING_PHASE_LABELS[latest.phase]}${latest.order?.orderGroupId ? `，订单编号：${latest.order.orderGroupId}` : ""}。`
        : "目前没有可查询的购物任务。",
      routing,
    };
  };

  const reviews = async (routing: IntentRouting): Promise<AssistantMessageResult> => {
    if (!task?.product) {
      let latest = task;
      if (task)
        latest = shoppingTaskUseCases.toView(
          await shoppingTaskUseCases.update(input.userid, task.taskId, (current) => {
            if (CANCELLABLE_PHASES.includes(current.phase)) current.data.reviewHold = true;
          })
        );
      return {
        task: latest,
        reply: "请先确定当前商品。已有自动任务会暂停自动提交，候选商品出现后可再查看评论。",
        routing,
        pauseTask: true,
      };
    }
    const result = await reviewAnalysisUseCase.analyze({
      userid: input.userid,
      taskId: task.taskId,
      question: input.query,
      refresh: routing.reviewMode === "refresh",
    });
    const reply = result.busy
      ? "当前商品的评论分析正在执行，请稍后查看进度。"
      : result.report.status === "empty"
        ? "当前商品在本次读取范围内没有公开评论，暂不能据此判断口碑。"
        : result.report.complete
          ? `已完成当前商品本次范围内 ${result.report.analyzedCount} 条公开评论的分析。`
          : `已读取 ${result.report.readCount}/${result.report.total} 条，已分析 ${result.report.analyzedCount}/${result.report.total} 条；结果尚不完整，可继续分析或刷新。`;
    return {
      task: result.task,
      reply,
      reviewAnalysis: result.report,
      routing,
      pauseTask: !!result.task.reviewHold,
    };
  };

  const transaction = async (
    action: "confirm_order" | "cancel_task",
    routing: IntentRouting
  ): Promise<AssistantMessageResult> => {
    if (!task || input.taskId !== task.taskId)
      return message("请先查看当前购物任务，再确认或取消。", routing);
    if (action === "cancel_task") {
      if (!task.canCancel)
        return message(`当前状态为“${SHOPPING_PHASE_LABELS[task.phase]}”，不能取消。`, routing);
      const canceled = await shoppingTaskUseCases.act(input.userid, task.taskId, "cancel");
      return {
        task: canceled,
        reply: `已接受取消。${SHOPPING_PHASE_LABELS[canceled.phase]}。`,
        routing,
        resumeTask: true,
      };
    }
    if (!task.canConfirm)
      return message(`当前状态为“${SHOPPING_PHASE_LABELS[task.phase]}”，还不能确认下单。`, routing);
    if (
      !input.quote ||
      input.quote.quoteId !== task.quote?.quote.quoteId ||
      input.quote.cartVersion !== task.quote?.quote.cartVersion
    )
      return message("报价已变化或尚未展示，请核对最新报价后再次确认下单。", routing);
    const confirmed = await shoppingTaskUseCases.act(input.userid, task.taskId, "confirm", input.quote);
    return { task: confirmed, reply: `${SHOPPING_PHASE_LABELS[confirmed.phase]}。`, routing };
  };

  const start = async (resolution: SearchResolution): Promise<AssistantMessageResult> => {
    if (active)
      return message("当前购物任务仍在处理中或等待确认。你可以查询进度，或先明确取消，再修改购物需求。", {
        layer: "context",
        engine: "state",
        action: "clarify",
        confidence: 1,
        reason: "active_task_blocks_replacement",
      });
    return {
      task: await shoppingTaskUseCases.create({
        ...input,
        dialogue: {
          intent: resolution.intent,
          routing: resolution.routing,
          unresolvedRequired: [],
          unresolvedPreferences: [],
        },
      }),
      routing: resolution.routing,
      resumeTask: true,
    };
  };

  return { message, status, reviews, transaction, start };
}
