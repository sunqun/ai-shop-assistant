import type { CatalogPort } from "@/lib/ports/catalog";

export function createCatalogUseCases(port: CatalogPort) {
  return {
    search: (intent: Parameters<CatalogPort["search"]>[0], pageSize: number, cursor?: string) =>
      port.search(intent, pageSize, cursor),
    searchForShopping: (intent: Parameters<CatalogPort["searchForShopping"]>[0]) =>
      port.searchForShopping(intent),
    listPage: (filter: Parameters<CatalogPort["listPage"]>[0], pageSize?: number, cursor?: string) =>
      port.listPage(filter, pageSize ?? 20, cursor),
    list: (filter?: Parameters<CatalogPort["list"]>[0]) => port.list(filter),
    get: (productId: string) => port.get(productId),
    getMany: (productIds: string[]) => port.getMany(productIds),
  };
}
