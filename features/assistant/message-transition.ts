import { SHOPPING_PHASE_LABELS } from "@/lib/common/shopping-phase-labels";
import { type ShoppingTask } from "@/contracts/shopping-task";
import type { ChatMessage } from "./task-types";

const CANCELLATION_PHASES: readonly ShoppingTask["phase"][] = [
  "cancel_pending", "link_creating", "canceled", "canceled_no_product", "canceled_link_failed",
];

/**
 * 把最新任务视图合并进消息流。
 *
 * - 普通任务进度原地更新；
 * - 订单与取消结果作为独立事件追加，同一事件只保留一条、后续刷新更新同一条；
 * - 恢复带评论分析的任务时追加一条恢复提示。
 */
export function applyTaskMessage(
  items: ChatMessage[],
  next: ShoppingTask,
  restoreReview: boolean,
  linkBase: string,
): ChatMessage[] {
  const cancellation = CANCELLATION_PHASES.includes(next.phase);
  const message: ChatMessage = {
    taskId: next.taskId,
    role: "assistant",
    text: cancellation
      ? next.quote ? "本次购物商品与报价" : "本次购物商品信息"
      : next.clarification || next.error || SHOPPING_PHASE_LABELS[next.phase],
    result: {
      status:
        next.phase === "ordered" ? "ordered" : next.phase === "failed" ? "failed" :
          next.quote ? "ready_for_confirmation" : undefined,
      differences: next.differences,
      product: next.product,
      quantity: next.quantity ?? 1,
      quote: next.quote,
      order: next.order,
    },
  };

  const index = items.findIndex((item) => item.taskId === next.taskId && !item.taskEvent);
  let updated = items;

  // 已有商品报价保留在历史位置；恢复终态任务时才补回商品报价摘要。
  if (next.phase === "ordered") {
    if (index < 0 && (next.product || next.quote))
      updated = [
        ...updated,
        {
          ...message,
          text: next.quote ? "本次购物商品与报价" : "本次购物商品信息",
          result: {
            ...message.result,
            status: next.quote ? "ready_for_confirmation" : undefined,
            order: undefined,
          },
        },
      ];
  } else if (!cancellation || (index < 0 && (next.product || next.quote)))
    updated = index < 0
      ? [...updated, message]
      : updated.map((item, position) => (position === index ? message : item));

  if (restoreReview && next.reviewAnalysis)
    updated = [
      ...updated,
      {
        role: "assistant",
        text: "已恢复当前商品最近一次评论分析。",
        reviewAnalysis: next.reviewAnalysis,
      },
    ];

  if (next.phase === "ordered") {
    const event: ChatMessage = {
      taskId: next.taskId,
      taskEvent: "order",
      role: "assistant",
      text: SHOPPING_PHASE_LABELS[next.phase],
      result: { status: "ordered", order: next.order },
    };
    const eventIndex = updated.findIndex(
      (item) => item.taskId === next.taskId && item.taskEvent === "order"
    );
    updated = eventIndex < 0
      ? [...updated, event]
      : updated.map((item, position) => (position === eventIndex ? event : item));
  }

  if (cancellation) {
    const event: ChatMessage = {
      taskId: next.taskId,
      taskEvent: "cancellation",
      role: "assistant",
      text: next.phase === "canceled_link_failed" && next.error
        ? next.error
        : SHOPPING_PHASE_LABELS[next.phase],
      shortLink: next.link
        ? `${linkBase}/handoff?token=${encodeURIComponent(next.link.urlToken)}`
        : undefined,
    };
    const eventIndex = updated.findIndex(
      (item) => item.taskId === next.taskId && item.taskEvent === "cancellation"
    );
    updated = eventIndex < 0
      ? [...updated, event]
      : updated.map((item, position) => (position === eventIndex ? event : item));
  }

  return updated;
}
