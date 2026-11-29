export type ShoppingTaskQuoteGuard = {
  assertNotTaskQuote(userid: string, quoteId: string): Promise<void>;
};
