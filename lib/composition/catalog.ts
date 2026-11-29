import "server-only";
import { createCatalogUseCases } from "@/lib/application/catalog/use-cases";
import { catalogRepository } from "@/lib/infrastructure/catalog/catalog-repository";

export const catalogUseCases = createCatalogUseCases(catalogRepository);
