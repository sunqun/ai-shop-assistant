/**
 * 购物任务（Shopping Task）业务编排层。：
 *   - createShoppingTask：创建任务（前置校验 AI 下单授权）
 *   - prepare：运行 ReAct 准备商品与报价（搜索 → 选品 → 加购 → 报价）
 *   - commitOrder：在取得提交权后真正下单（消费库存预留）
 *   - finishCancellation：取消后生成支付短链
 *   - actOnShoppingTask：统一动作入口，在持锁状态下做状态机迁移
 *
 * 核心约束：所有状态迁移都发生在 updateTask 持有的行锁事务内；事务内不调用模型/业务工具，
 * 真正耗时的模型调用与下单在锁外执行，通过 operationToken 抢占与释放保证互斥。
 */
import type { ShoppingTaskOperations } from "@/lib/ports/shopping-task-operations";
import type { ShoppingTaskPersistence } from "@/lib/ports/repositories/shopping-task-repository";
import type { ShoppingTaskAuthorization } from "@/lib/ports/shopping-task-authorization";
import type { DialogueSnapshot } from "@/lib/intent/type";
import type { ShoppingTask } from "@/lib/domain/shopping-tasks/types";
import type { CommerceRuntime } from "@/lib/ports/commerce";
import { ShoppingTaskError } from "@/lib/domain/shopping-tasks/errors";
import { createShoppingTaskSideEffects } from "./side-effects";
import { applyShoppingTaskTransition, type ShoppingTaskAction } from "@/lib/domain/shopping-tasks/action-transition";
export type { ShoppingTaskAction } from "@/lib/domain/shopping-tasks/action-transition";

export function createShoppingTaskService(
  shoppingTaskOperations: ShoppingTaskOperations,
  persistence: ShoppingTaskPersistence,
  authorization: ShoppingTaskAuthorization,
  runtime: Pick<CommerceRuntime, "id" | "now">,
) {
  // 自动流程在报价完成后等待的延时，前端到期后再 advance，服务端会二次校验真实截止时间。
  const SUBMISSION_DELAY_MS = 3000;
  const sideEffects = createShoppingTaskSideEffects(
    shoppingTaskOperations,
    persistence,
    SUBMISSION_DELAY_MS,
    runtime,
  );

// 创建购物任务：先校验用户已完成 AI 下单授权，再写入任务并返回前端视图。
async function createShoppingTask(input: {
  userid: string;
  query: string;
  idempotencyKey: string;
  dialogue?: DialogueSnapshot;
}): Promise<ShoppingTask> {
  if (!(await authorization.isAuthorized(input.userid)))
    throw new ShoppingTaskError(
      "AUTHORIZATION_REQUIRED",
      "请先完成 AI 下单授权后使用购物流程。"
    );
  return persistence.toView(
    await persistence.create({
      ...input,
      data: input.dialogue ? { dialogue: input.dialogue } : undefined,
    })
  );
}

// 任务动作统一入口：在持锁事务内完成状态机迁移，锁外执行对应的耗时操作。
async function actOnShoppingTask(
  userid: string,
  taskId: string,
  action: ShoppingTaskAction,
  confirmation?: { cartVersion: number; quoteId: string }
): Promise<ShoppingTask> {
  const token = runtime.id();
  let operation: "prepare" | "commit" | "cancel" | null = null;
  const task = await persistence.update(userid, taskId, (current) => {
    operation = applyShoppingTaskTransition({
      current,
      action,
      now: runtime.now(),
      token,
      submissionDelayMs: SUBMISSION_DELAY_MS,
      confirmation,
      isOperationStale: persistence.isOperationStale,
    });
  });
  // 锁外执行对应的耗时操作，完成后回写结果。
  if (operation === "prepare") await sideEffects.prepare(userid, taskId, token, task);
  else if (operation === "commit") await sideEffects.commitOrder(userid, taskId, token, task);
  else if (operation === "cancel") await sideEffects.finishCancellation(userid, taskId);
  return persistence.toView(await persistence.get(userid, taskId));
}

  return { createShoppingTask, actOnShoppingTask };
}
