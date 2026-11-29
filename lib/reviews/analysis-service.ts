import { getCatalogProduct } from "@/lib/catalog";
import { invokeAgentTool } from "@/lib/agent/tool-registry";
import { createReviewAnalysisService } from "@/lib/application/reviews/service";
import * as taskStore from "@/lib/infrastructure/repositories/shopping-task-persistence";
import type { ReviewAnalysisDependencies } from "@/lib/ports/review-analysis-dependencies";

const dependencies: ReviewAnalysisDependencies = {
  task: {
    get: (...args) => taskStore.getTask(...args),
    update: (...args) => taskStore.updateTask(...args),
    toView: (...args) => taskStore.taskView(...args),
  },
  catalog: { getProduct: (productId) => getCatalogProduct(productId) },
  reviews: {
    read: (productId, pageSize, cursor) =>
      invokeAgentTool("read_product_reviews", { productId, pageSize, cursor }),
  },
};

export const analyzeCurrentProductReviews =
  createReviewAnalysisService(dependencies).analyze;
