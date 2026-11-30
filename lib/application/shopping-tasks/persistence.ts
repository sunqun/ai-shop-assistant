import type { ShoppingTaskRepository, ShoppingTaskPersistence } from "@/lib/ports/repositories/shopping-task-repository";
import type { TransactionPort } from "@/lib/ports/transaction";
import type { CommerceRuntime } from "@/lib/ports/commerce";
import type { TaskRecord } from "@/lib/domain/shopping-tasks/types";
import { completeTaskMutation, assertTaskRequest } from "@/lib/domain/shopping-tasks/persistence-rules";
import { taskView, isOperationStale } from "@/lib/domain/shopping-tasks/state-machine";
import { ShoppingTaskError } from "@/lib/domain/shopping-tasks/errors";

export function createTaskPersistence(repository: ShoppingTaskRepository, transactions: TransactionPort, runtime: Pick<CommerceRuntime, "id">) {
  const get: ShoppingTaskPersistence["get"] = (userid, taskId) => transactions.read(async (tx) => {
    const task = await repository.get(tx, userid, taskId);
    if (!task) throw new ShoppingTaskError("TASK_NOT_FOUND", "购物任务不存在。");
    return task;
  });
  const persistence: ShoppingTaskPersistence = {
    get, toView: taskView, isOperationStale,
    getActive: (userid) => transactions.read((tx) => repository.active(tx, userid)),
    update: (userid, taskId, mutate) => transactions.run(async (tx) => {
      const task = await repository.get(tx, userid, taskId, true);
      if (!task) throw new ShoppingTaskError("TASK_NOT_FOUND", "购物任务不存在。");
      mutate(task);
      completeTaskMutation(task);
      await repository.save(tx, task);
      return task;
    }),
    create: async (input) => {
      await transactions.read(async (tx) => {
        const task: TaskRecord = { taskId: runtime.id(), userid: input.userid, query: input.query,
          phase: "queued", revision: 1, data: input.data ?? {}, commitAfter: null,
          operationToken: null, operationStartedAt: null, activeUser: input.userid };
        await repository.insert(tx, task, input.idempotencyKey);
      });
      return transactions.read(async (tx) => {
        const task = await repository.byRequest(tx, input.userid, input.idempotencyKey);
        if (!task) throw new ShoppingTaskError("ACTIVE_TASK_EXISTS", "已有购物任务正在执行，请先完成或取消当前任务。");
        assertTaskRequest(task, input.query);
        return task;
      });
    },
  };
  return {
    ...persistence,
    assertNotTaskQuote: (userid: string, quoteId: string) => transactions.read(async (tx) => {
      if (await repository.quoteTask(tx, userid, quoteId)) throw new ShoppingTaskError("TASK_CONFIRM_REQUIRED", "请通过当前购物任务确认订单。");
    }),
  };
}
