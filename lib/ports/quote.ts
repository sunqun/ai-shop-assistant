import type { QuoteInput, QuoteResult } from "@/lib/application/quotes/types";

export type QuotePort = {
  quote(input: QuoteInput): Promise<QuoteResult>;
};
