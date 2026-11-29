import type { CatalogProduct, ProductListFilter, ProductSearchIntent, ProductSearchPage } from "@/lib/catalog/types";

export type CatalogPort = {
  findExactSubject(subject: string): Promise<string | null>;
  search(intent: ProductSearchIntent, pageSize: number, cursor?: string): Promise<ProductSearchPage>;
  searchForShopping(intent: ProductSearchIntent): Promise<ProductSearchPage>;
  listPage(filter: ProductListFilter, pageSize: number, cursor?: string): Promise<{ products: CatalogProduct[]; nextCursor: string | null }>;
  list(filter?: ProductListFilter): Promise<CatalogProduct[]>;
  get(productId: string): Promise<CatalogProduct | null>;
  getMany(productIds: string[]): Promise<Map<string, CatalogProduct>>;
};
