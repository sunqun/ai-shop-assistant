import type { CatalogCategory, CatalogProduct, CatalogReview, ProductListFilter, ProductSearchIntent } from "@/lib/domain/catalog/types";
import type { ReviewSnapshotReader } from "@/lib/ports/review-analysis";
export type CatalogPort = {
  get(productId: string): Promise<CatalogProduct | null>;
  getMany(productIds: string[]): Promise<Map<string, CatalogProduct>>;
  page(filter: ProductListFilter, pageSize: number, afterId?: string): Promise<CatalogProduct[]>;
  aliases(terms: string[]): Promise<Array<{ alias: string; canonicalTerm: string }>>;
  exactTerms(subject: string): Promise<string[]>;
  batch(intent: ProductSearchIntent, termGroups: string[][], limit: number, afterId?: string): Promise<CatalogProduct[]>;
};
export type CategoryRepository = { list(): Promise<CatalogCategory[]> };
export type ReviewRepository = ReviewSnapshotReader & {
  get(productId: string, reviewId: string): Promise<CatalogReview | null>;
  list(productId: string, pageSize: number, cursor?: string): Promise<{ reviews: CatalogReview[]; nextCursor: string | null }>;
};
