/**
 * 对话执行入口：只负责一次意图解析和动作路由。
 * 具体任务读取、评论分析和交易动作由独立适配模块处理。
 */
import { isEmptyIntent, makeIntentSummary } from "@/lib/intent/intent-utils";
import { isSearchResolution } from "@/lib/domain/assistant/intent-rules";
import type { SearchResolution } from "@/lib/intent/type";
import type { AssistantMessageDependencies } from "@/lib/ports/assistant-message";
import type { AssistantMessageInput, AssistantMessageResult } from "@/lib/application/assistant/dialogue-types";
import { createDialogueActions } from "@/lib/application/assistant/dialogue-actions";
import { loadDialogueRuntime } from "@/lib/application/assistant/dialogue-context";
import { canReserveFlashSale } from "@/lib/domain/flash-sale/rules";

export type { AssistantMessageInput, AssistantMessageResult } from "@/lib/application/assistant/dialogue-types";

export function createAssistantMessageUseCase(dependencies: AssistantMessageDependencies) {
return { async handle(input: AssistantMessageInput): Promise<AssistantMessageResult> {
  const runtime = await loadDialogueRuntime(input, dependencies.tasks);
  const { active, activeTask, task, state } = runtime;
  const actions = createDialogueActions(runtime, dependencies);

  // 传入的 taskId 与当前活动任务不一致时，拒绝操作，避免串任务。
  if (active && input.taskId && active.taskId !== input.taskId) {
    return {
      task: activeTask,
      reply: "已有另一项购物任务正在执行，请先查看该任务再操作。",
      routing: {
        layer: "rule",
        engine: "rules",
        action: "clarify",
        confidence: 1,
        reason: "active_task_changed",
      },
    };
  }

  const previous = task?.dialogue?.intent;
  const resolution = await dependencies.resolveIntent(
    input.query,
    previous && task ? [{ query: task.query, intentSummary: makeIntentSummary(previous) }] : [],
    state
  );
  const { routing } = resolution;
  const action = routing.action;

  if (action === "reserve_flash_sale") {
    const unsupported = routing.confidence < 0.8 || !dependencies.flashSale ||
      !canReserveFlashSale(input.query, resolution.intent);
    if (unsupported) return actions.message(
      "福袋限购一组，调试阶段预约后60秒自动尝试独立下单；你的附加条件尚未确认，本次未创建预约。可明确输入“预约福袋”按此规则预约。", routing);
    return {
      task,
      reservation: await dependencies.flashSale!.create(input),
      reply: "福袋预约信息已同步，请查看预约卡片。你可以继续选购其他商品。",
      routing,
    };
  }

  if (action === "analyze_reviews" && routing.confidence >= 0.8) return actions.reviews(routing);
  if (action === "query_status" && routing.confidence >= 0.8) return actions.status(routing);
  if (
    (action === "confirm_order" || action === "cancel_task") &&
    routing.engine === "rules" &&
    routing.reason === "exact_command"
  )
    return actions.transaction(action, routing);

  if (["confirm_order", "cancel_task"].includes(action))
    return actions.message(
      "请明确输入“确认下单”或“取消下单”，也可以使用对应任务按钮。当前消息没有执行交易操作。",
      routing
    );
  if (!isSearchResolution(resolution))
    return actions.message(
      resolution.reply || "请再说明你想找的商品、要补充的条件，或当前想执行的操作。",
      routing
    );
  if (isEmptyIntent(resolution.intent))
    return actions.message("请告诉我想找哪类商品；涉及“它”“那个”时，需要先有明确的候选商品。", routing);
  return actions.start({ intent: resolution.intent, routing } satisfies SearchResolution);
} };
}
