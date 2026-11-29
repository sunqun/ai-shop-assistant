import {
  getCatalogProduct,
  getCatalogProducts,
  listProductPage,
  listProducts,
  searchCatalogProducts,
  searchShoppingProducts,
  findExactCatalogSubject,
} from "@/lib/catalog/products";
import type { CatalogPort } from "@/lib/ports/catalog";

export const catalogRepository: CatalogPort = {
  findExactSubject: findExactCatalogSubject,
  search: searchCatalogProducts,
  searchForShopping: searchShoppingProducts,
  listPage: listProductPage,
  list: listProducts,
  get: getCatalogProduct,
  getMany: getCatalogProducts,
};
