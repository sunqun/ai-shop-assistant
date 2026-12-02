import "server-only";
import { createCatalogUseCases } from "@/lib/application/catalog/use-cases";
import { productRepository } from "@/lib/infrastructure/repositories/product-repository";
import { categoryRepository } from "@/lib/infrastructure/repositories/category-repository";
import { reviewRepository } from "@/lib/infrastructure/repositories/review-repository";
import { catalogAssessmentLLM } from "@/lib/infrastructure/llm/catalog-assessment";
export const catalogUseCases = createCatalogUseCases(
  productRepository,
  categoryRepository,
  reviewRepository,
  catalogAssessmentLLM
);
export const searchCatalogProducts = catalogUseCases.search;
export const searchShoppingProducts = catalogUseCases.searchForShopping;
export const listProductPage = catalogUseCases.listPage;
export const assessCatalogConditions = catalogUseCases.assess;
