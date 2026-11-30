export type QuoteInput = {
  userid: string;
  cartVersion: number;
  expectedSource?: "WEB" | "AI";
  selectedSkuIds?: string[];
  shoppingTaskId?: string;
  mcpAuthorized?: boolean;
};

export type QuoteResult = {
  quote: {
    quoteId: string;
    cartId: string;
    cartVersion: number;
    currency: "TWD";
    subtotalMinor: number;
    discountMinor: number;
    shippingMinor: number;
    totalDueMinor: number;
    promotion: string;
    label: string;
    ruleVersion: string;
    expiresAt: string;
  };
  appliedRules: string[];
};
