import type { CatalogProduct } from "@/lib/catalog/types";
import type { ConditionAssessment } from "@/lib/domain/catalog/condition-assessment";
export type CatalogAssessmentLLM = {
  assess(input: { products: CatalogProduct[]; conditions: Array<{ id: string; text: string; required: boolean }>; pending: Array<{ productId: string; conditionId: string }> }): Promise<ConditionAssessment[]>;
};
