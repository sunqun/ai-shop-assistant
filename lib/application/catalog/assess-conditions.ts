import type { CatalogProduct, ProductSearchIntent } from "@/lib/domain/catalog/types";
import type { CatalogAssessmentLLM } from "@/lib/ports/catalog-assessment";
import {
  prepareCatalogAssessment,
  completeCatalogAssessment,
} from "@/lib/domain/catalog/condition-assessment";
export function createConditionAssessment(llm: CatalogAssessmentLLM) {
  return async (
    products: CatalogProduct[],
    intent: ProductSearchIntent,
    retainMismatches = false
  ) => {
    const prepared = prepareCatalogAssessment(products, intent);
    const assessments = prepared.pending.length ? await llm.assess(prepared) : [];
    return completeCatalogAssessment(prepared, assessments, retainMismatches);
  };
}
