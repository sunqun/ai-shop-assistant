import type { CatalogPort, CategoryRepository, ReviewRepository } from "@/lib/ports/catalog";
import type { CatalogAssessmentLLM } from "@/lib/ports/catalog-assessment";
import type { ProductListFilter } from "@/lib/domain/catalog/types";
import { listProductPage } from "./list-products";
import { createCatalogSearch } from "./search-products";
import { createConditionAssessment } from "./assess-conditions";
export function createCatalogUseCases(repository: CatalogPort, categories: CategoryRepository, reviews: ReviewRepository, llm: CatalogAssessmentLLM) {
  const assess = createConditionAssessment(llm);
  const search = createCatalogSearch(repository, assess);
  return {
    ...search,
    assess,
    findExactSubject: async (subject: string) => { const terms = await repository.exactTerms(subject); return terms.length === 1 ? terms[0] : null; },
    get: (id: string) => repository.get(id),
    getMany: (ids: string[]) => repository.getMany(ids),
    listPage: (filter: ProductListFilter = {}, size = 20, cursor?: string) => listProductPage(repository, filter, size, cursor),
    list: async (filter: ProductListFilter = {}) => (await listProductPage(repository, filter, 100)).products,
    categories: () => categories.list(),
    review: (productId: string, reviewId: string) => reviews.get(productId, reviewId),
    reviews: (productId: string, size: number, cursor?: string) => reviews.list(productId, size, cursor),
  };
}
