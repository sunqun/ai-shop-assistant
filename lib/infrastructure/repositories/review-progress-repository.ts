import "server-only";
import type { RowDataPacket } from "mysql2/promise";
import { ShoppingTaskError } from "@/lib/domain/shopping-tasks/errors";
import type { ReviewProgressRepository } from "@/lib/ports/review-analysis";
import { transactionConnection } from "@/lib/infrastructure/transaction";
import { fromRow } from "./shopping-task-mapping";
import { shoppingTaskRepository } from "./shopping-task-repository";
import { transactions } from "@/lib/infrastructure/transaction";

export const reviewProgressRepository: ReviewProgressRepository = {
  get: (userid, taskId) => transactions.read(async (tx) => {
    const task = await shoppingTaskRepository.get(tx, userid, taskId);
    if (!task) throw new ShoppingTaskError("TASK_NOT_FOUND", "购物任务不存在。");
    return task;
  }),
  async getForUpdate(context, userid, taskId) {
    const [rows] = await transactionConnection(context).query<RowDataPacket[]>(
      "SELECT * FROM shopping_tasks WHERE task_id = ? AND userid = ? FOR UPDATE",
      [taskId, userid]
    );
    if (!rows[0]) throw new ShoppingTaskError("TASK_NOT_FOUND", "购物任务不存在。");
    return fromRow(rows[0]);
  },
  async save(context, task) {
    await transactionConnection(context).execute(
      "UPDATE shopping_tasks SET data_json = ?, revision = revision + 1 WHERE task_id = ? AND userid = ?",
      [JSON.stringify(task.data), task.taskId, task.userid]
    );
    task.revision += 1;
  },
};
