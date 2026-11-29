import "server-only";
import { createCartUseCases } from "@/lib/application/cart/use-cases";
import { commerceDependencies } from "./commerce-dependencies";

export const cartUseCases = createCartUseCases(commerceDependencies);
