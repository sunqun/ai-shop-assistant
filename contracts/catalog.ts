import type { CatalogProduct, CatalogReview, CatalogCategory } from "./catalog-domain";

export type ProductsResponse = { products: CatalogProduct[]; nextCursor: string | null };
export type CategoriesResponse = { categories: CatalogCategory[] };
export type ProductDetailResponse = { product: CatalogProduct; reviews: CatalogReview[]; nextCursor?: string | null };
export type ReviewPageResponse = { reviews: CatalogReview[]; nextCursor: string | null };
