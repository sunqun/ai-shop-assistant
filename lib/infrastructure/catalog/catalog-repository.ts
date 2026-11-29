import {
  getCatalogProduct,
  getCatalogProducts,
  listProductPage,
  listProducts,
  searchCatalogProducts,
  searchShoppingProducts,
} from "@/lib/catalog/products";
import type { CatalogPort } from "@/lib/ports/catalog";

export const catalogRepository: CatalogPort = {
  search: searchCatalogProducts,
  searchForShopping: searchShoppingProducts,
  listPage: listProductPage,
  list: listProducts,
  get: getCatalogProduct,
  getMany: getCatalogProducts,
};
