export type CartSource = "WEB" | "AI";
export type CartRecord = {
  cartId: string;
  userid: string;
  source: CartSource;
  cartVersion: number;
  expiresAt: string | null;
};
export type CartItem = {
  skuId: string;
  productId: string;
  requestedQuantity: number;
  allocatedQuantity: number;
  unavailableQuantity: number;
};
export type StockRecord = { skuId: string; onHand: number; reserved: number };
export type Reservation = {
  cartId: string;
  skuId: string;
  quantity: number;
  status: "ACTIVE" | "RELEASED" | "EXPIRED" | "CONSUMED";
  expiresAt: string | null;
};
export type CommerceProduct = {
  id: string;
  name: string;
  price: number;
  currency: string;
  stock: number;
};
export type PromotionFacts = {
  consumedPromotions: string[];
  ownsTask: boolean;
  mcpAuthorized: boolean;
};
export type QuoteRecord = {
  quoteId: string;
  cartId: string;
  cartVersion: number;
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  totalMinor: number;
  promotion: string;
  ruleVersion: string;
  expiresAt: string;
  consumedAt: string | null;
  selectedSkuIds: unknown;
  shoppingTaskId: string | null;
};
export type OrderSnapshot<S extends CartSource = CartSource> = {
  orderGroupId: string;
  source: S;
  orders: Array<{ orderId: string }>;
  audit: { provenance: S extends "WEB" ? "web" : "assistant"; userId: string };
};
export type OrderRecord = {
  orderGroupId: string;
  cartId: string;
  cartVersion: number;
  quoteId: string;
  source: CartSource;
  response: OrderSnapshot | null;
};
export type OrderHistoryRecord = {
  orderGroupId: string;
  source: CartSource;
  userid: string;
  idempotencyKey: string;
  quoteTaskId: string | null;
  taskOwnerId: string | null;
  createdAt: string;
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  totalMinor: number;
  promotion: string;
  items: Array<{
    skuId: string;
    productName: string | null;
    quantity: number;
    unitPriceMinor: number;
  }>;
};
