import type { CatalogProduct } from "@/lib/catalog";
import type { ReviewSnapshotPage } from "@/lib/catalog/reviews";
import type { McpToolResult } from "@/lib/mcp/types";
import type { TaskRecord } from "@/lib/domain/shopping-tasks/types";
import type { ShoppingTask } from "@/lib/shop-task/shopping-task-types";

export type ReviewAnalysisDependencies = {
  task: {
    get(userid: string, taskId: string): Promise<TaskRecord>;
    update(userid: string, taskId: string, mutate: (task: TaskRecord) => void): Promise<TaskRecord>;
    toView(task: TaskRecord): ShoppingTask;
  };
  catalog: {
    getProduct(productId: string): Promise<CatalogProduct | null>;
  };
  reviews: {
    read(productId: string, pageSize: number, cursor?: string): Promise<McpToolResult<ReviewSnapshotPage>>;
  };
};
