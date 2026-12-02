/**
 * 对话执行入口：只负责一次意图解析和动作路由。
 * 具体任务读取、评论分析和交易动作由独立适配模块处理。
 */
import { isEmptyIntent, makeIntentSummary } from "@/lib/intent/intent-utils";
import { isSearchResolution } from "@/lib/domain/assistant/intent-rules";
import type { SearchResolution } from "@/lib/intent/type";
import type { AssistantMessageDependencies } from "@/lib/ports/assistant-message";
import type {
  AssistantMessageInput,
  AssistantMessageResult,
} from "@/lib/application/assistant/dialogue-types";
import { createDialogueActions } from "@/lib/application/assistant/dialogue-actions";
import { loadDialogueRuntime } from "@/lib/application/assistant/dialogue-context";

export type {
  AssistantMessageInput,
  AssistantMessageResult,
} from "@/lib/application/assistant/dialogue-types";

export function createAssistantMessageUseCase(dependencies: AssistantMessageDependencies) {
  return {
    async handle(input: AssistantMessageInput): Promise<AssistantMessageResult> {
      const runtime = await loadDialogueRuntime(input, dependencies.tasks);
      const { active, activeTask, task, state } = runtime;
      // actions 封装各动作适配器（搜索/交易/评论/状态/消息），下面按 routing 结果分发。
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

      // 组装意图历史：只带上一轮查询文本 + 意图摘要，供 resolveIntent 做指代消解。
      const previous = task?.dialogue?.intent;
      // 一次意图解析得到 routing（动作 + 置信度 + 命中层级）和完整搜索条件。
      const resolution = await dependencies.resolveIntent(
        input.query,
        previous && task ? [{ query: task.query, intentSummary: makeIntentSummary(previous) }] : [],
        state
      );
      const { routing } = resolution;
3      const action = routing.action;

ni      // 以下按动作分发；交易类只有「规则层 + 精确命令」才真正执行，模型建议不构成执行授权。
      // 1) 评论分析（只读）
      if (action === "analyze_reviews" && routing.confidence >= 0.8)
        return actions.reviews(routing);
      // 2) 查询任务进度
      if (action === "query_status" && routing.confidence >= 0.8) return actions.status(routing);
      // 3) 交易：仅规则引擎命中的精确命令才落交易，模型猜测只提示不执行。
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
      // 4) 非搜索动作（闲聊/澄清/未达搜索置信度）直接回话。
      if (!isSearchResolution(resolution))
        return actions.message(
          resolution.reply || "请再说明你想找的商品、要补充的条件，或当前想执行的操作。",
          routing
        );
      // 5) 搜索但意图为空（如纯指代词且无候选）时澄清。
      if (isEmptyIntent(resolution.intent))
        return actions.message(
          "请告诉我想找哪类商品；涉及“它”“那个”时，需要先有明确的候选商品。",
          routing
        );
      // 6) 其余为有效搜索，交给搜索动作发起/继续搜索。
      return actions.start({ intent: resolution.intent, routing } satisfies SearchResolution);
    },
  };
}
