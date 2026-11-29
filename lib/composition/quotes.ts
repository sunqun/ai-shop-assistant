import "server-only";
import { createQuoteUseCases } from "@/lib/application/quotes/use-cases";
import { commerceDependencies } from "./commerce-dependencies";

export const quoteUseCases = createQuoteUseCases(commerceDependencies);
