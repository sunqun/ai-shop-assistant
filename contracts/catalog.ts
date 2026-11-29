import type {
  CatalogProduct,
  CatalogReview,
  CatalogCategory,
  ProductListFilter,
  ProductSearchIntent,
  NumericSpecConstraint,
  ProductDifference,
  ProductSearchPage,
} from "@/lib/domain/catalog/types";

export type {
  CatalogProduct,
  CatalogReview,
  CatalogCategory,
  ProductListFilter,
  ProductSearchIntent,
  NumericSpecConstraint,
  ProductDifference,
  ProductSearchPage,
};

export type ProductsResponse = { products: CatalogProduct[]; nextCursor: string | null };
export type CategoriesResponse = { categories: CatalogCategory[] };
export type ProductDetailResponse = { product: CatalogProduct; reviews: CatalogReview[]; nextCursor?: string | null };
export type ReviewPageResponse = { reviews: CatalogReview[]; nextCursor: string | null };
