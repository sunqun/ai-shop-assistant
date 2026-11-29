import type { ShoppingPhase, ShoppingTaskData } from "@/lib/shop-task/shopping-task-types";

export type TaskRecord = {
  taskId: string;
  userid: string;
  query: string;
  phase: ShoppingPhase;
  revision: number;
  data: ShoppingTaskData;
  commitAfter: string | null;
  operationToken: string | null;
  operationStartedAt: string | null;
  activeUser: string | null;
};
