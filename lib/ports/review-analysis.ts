import type { CatalogReview, CatalogProduct } from "@/lib/domain/catalog/types";
import type { ReviewAnalysisReport, ReviewSnapshotPage } from "@/lib/domain/reviews/types";
import type { ReviewObservation, ReviewQuestionContext } from "@/lib/domain/reviews/rules";
import type { TaskRecord, ShoppingTask } from "@/lib/domain/shopping-tasks/types";
import type { TransactionContext, TransactionPort } from "@/lib/ports/transaction";
import type { CommerceRuntime } from "@/lib/ports/commerce";

export type ReviewAnalysisInput = {
  userid: string;
  taskId: string;
  question: string;
  refresh?: boolean;
};

export type ReviewAnalysisResult = {
  task: ShoppingTask;
  report: ReviewAnalysisReport;
  busy: boolean;
};

export type ReviewSnapshotReader = {
  read(productId: string, pageSize: number, cursor?: string): Promise<ReviewSnapshotPage>;
};

export type ReviewAnalysisLLM = {
  analyzeBatch(
    reviews: CatalogReview[],
    signal: AbortSignal,
  ): Promise<{
    observations: ReviewObservation[];
    rejectedEvidence: number;
  }>;
  answer(context: ReviewQuestionContext): Promise<{ answer: string; findingKeys: string[] } | null>;
};

export type ReviewProgressRepository = {
  get(userid: string, taskId: string): Promise<TaskRecord>;
  getForUpdate(context: TransactionContext, userid: string, taskId: string): Promise<TaskRecord>;
  save(context: TransactionContext, task: TaskRecord): Promise<void>;
};

export type ReviewAnalysisDependencies = {
  progress: ReviewProgressRepository;
  transactions: TransactionPort;
  catalog: { getProduct(productId: string): Promise<CatalogProduct | null> };
  reviews: ReviewSnapshotReader;
  llm: ReviewAnalysisLLM;
  runtime: Pick<CommerceRuntime, "id" | "now" | "hash">;
};
