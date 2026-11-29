import "server-only";
import { createQuoteUseCases } from "@/lib/application/quotes/use-cases";
import { quoteRepository } from "@/lib/infrastructure/quotes/quote-repository";

export const quoteUseCases = createQuoteUseCases(quoteRepository);
