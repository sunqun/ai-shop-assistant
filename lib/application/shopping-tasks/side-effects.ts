import { OrderServiceError } from "@/lib/domain/commerce/errors";
import { ShoppingTaskError } from "@/lib/domain/shopping-tasks/errors";
import type { TaskRecord } from "@/lib/domain/shopping-tasks/types";
import type { ShoppingTaskOperations } from "@/lib/ports/shopping-task-operations";
import type { ShoppingTaskPersistence } from "@/lib/ports/repositories/shopping-task-repository";
import type { CommerceRuntime } from "@/lib/ports/commerce";

function release(task: TaskRecord): void {
  task.operationToken = null;
  task.operationStartedAt = null;
}

export function createShoppingTaskSideEffects(
  shoppingTaskOperations: ShoppingTaskOperations,
  persistence: ShoppingTaskPersistence,
  submissionDelayMs: number,
  runtime: Pick<CommerceRuntime, "id" | "now">,
) {
  async function prepare(userid: string, taskId: string, token: string, task: TaskRecord): Promise<void> {
    let outcome: Awaited<ReturnType<typeof shoppingTaskOperations.runPreparation>> | undefined;
    try {
      outcome = await shoppingTaskOperations.runPreparation({
        userid,
        query: task.query,
        dialogue: task.data.dialogue,
        control: {
          shoppingTaskId: taskId,
          signal: AbortSignal.timeout(90_000),
          cartIdempotencyKey: `shopping:${taskId}:cart`,
          beforeTool: async (phase) => {
            await persistence.update(userid, taskId, (current) => {
              if (current.operationToken !== token || current.phase === "cancel_pending") {
                const error = new Error("Shopping task canceled or no longer owned");
                error.name = "AbortError";
                throw error;
              }
              if (phase) current.phase = phase;
            });
          },
          onProgress: async (data) => {
            await persistence.update(userid, taskId, (current) => {
              if (current.operationToken === token) current.data = { ...current.data, ...data };
            });
          },
        },
      });
    } catch (error) {
      console.warn("shopping task preparation stopped", {
        taskId,
        type: error instanceof Error ? error.name : "unknown",
      });
    }
    const prepared = await persistence.update(userid, taskId, (current) => {
      if (current.operationToken !== token) return;
      release(current);
      if (current.phase === "cancel_pending") return;
      if (outcome?.status === "needs_clarification" || current.data.clarification) {
        current.phase = "needs_clarification";
        current.commitAfter = null;
        current.data.clarification = outcome?.message ?? current.data.clarification;
      } else if (current.data.quote && current.data.product) {
        const needsAcceptance = !!current.data.differences?.length;
        current.phase = needsAcceptance ? "awaiting_confirmation" : "ready_to_order";
        current.commitAfter = needsAcceptance
          ? null
          : new Date(runtime.now() + submissionDelayMs).toISOString();
      } else {
        current.phase = "failed";
        current.data.error = current.data.error ?? outcome?.message ?? "助手未能完成商品与报价准备，请重新发起购物需求。";
      }
    });
    if (prepared.phase === "cancel_pending" && !prepared.operationToken)
      await finishCancellation(userid, taskId);
  }

  async function finishCancellation(userid: string, taskId: string): Promise<void> {
    const token = runtime.id();
    let acquired = false;
    const task = await persistence.update(userid, taskId, (current) => {
      if (current.phase !== "cancel_pending" || current.operationToken) return;
      if (!current.data.product) {
        current.phase = "canceled_no_product";
        return;
      }
      current.phase = "link_creating";
      current.operationToken = token;
      current.operationStartedAt = new Date(runtime.now()).toISOString();
      acquired = true;
    });
    if (!acquired || !task.data.product) return;
    try {
      const link = await shoppingTaskOperations.createPaymentLink({
        userid,
        productId: task.data.product.id,
        quantity: task.data.quantity ?? 1,
        linkId: taskId,
      });
      await persistence.update(userid, taskId, (current) => {
        if (current.operationToken !== token) return;
        current.data.link = { urlToken: link.urlToken };
        delete current.data.error;
        current.phase = "canceled";
        release(current);
      });
    } catch {
      await persistence.update(userid, taskId, (current) => {
        if (current.operationToken !== token) return;
        current.phase = "canceled_link_failed";
        current.data.error = "已停止直接下单，但支付短链生成失败，请重试生成。";
        release(current);
      });
    }
  }

  async function commitOrder(userid: string, taskId: string, token: string, task: TaskRecord): Promise<void> {
    const quote = task.data.quote?.quote;
    if (!quote) throw new ShoppingTaskError("QUOTE_REQUIRED", "请先生成有效报价。");
    try {
      const order = await shoppingTaskOperations.submitOrder({
        userid,
        cartVersion: quote.cartVersion,
        quoteId: quote.quoteId,
        idempotencyKey: `shopping:${taskId}:order`,
      });
      await persistence.update(userid, taskId, (current) => {
        if (current.operationToken !== token) return;
        current.data.order = order;
        delete current.data.error;
        current.phase = "ordered";
        release(current);
      });
    } catch (error) {
      await persistence.update(userid, taskId, (current) => {
        if (current.operationToken !== token) return;
        if (error instanceof OrderServiceError) {
          current.phase = "failed";
          current.data.errorCode = error.code;
          const messages: Record<string, string> = {
            AUTHORIZATION_REQUIRED: "请先完成 AI 下单授权。",
            OUT_OF_STOCK: "库存不足，本次下单已终止，请重新选择商品。",
            CART_RESERVATION_EXPIRED: "库存预留已到期，本次下单未完成，请重新核验库存。",
            QUOTE_EXPIRED: "报价已失效，价格或优惠可能已变化，请获取并核对新报价后继续。",
            CART_VERSION_CONFLICT: "购物车已变化，本次下单未完成，请重新获取报价。",
          };
          current.data.error = messages[error.code] ?? "订单未能创建，请重新核对商品、库存和报价。";
        } else {
          current.phase = "reconciling_result";
          current.data.error = "订单结果暂不确定，请核对原任务，勿重复购买。";
        }
        release(current);
      });
    }
  }

  return { prepare, finishCancellation, commitOrder };
}
