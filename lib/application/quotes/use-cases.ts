import type { QuotePort } from "@/lib/ports/quote";

export function createQuoteUseCases(port: QuotePort) {
  return {
    quote: (input: Parameters<QuotePort["quote"]>[0]) => port.quote(input),
  };
}
