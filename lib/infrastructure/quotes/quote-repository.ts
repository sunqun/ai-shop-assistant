import { quoteCart } from "@/lib/repository/quote-service";
import type { QuotePort } from "@/lib/ports/quote";

export const quoteRepository: QuotePort = {
  quote: quoteCart,
};
