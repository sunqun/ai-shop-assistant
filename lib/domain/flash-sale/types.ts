export type FlashSaleStatus =
  | "scheduled"
  | "processing"
  | "ordered"
  | "canceled"
  | "sold_out"
  | "price_changed"
  | "failed";

export type FlashSalePrice = {
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  totalDueMinor: number;
  ruleVersion: string;
  promotion: string;
};

export type FlashSaleReservation = {
  reservationId: string;
  userid: string;
  shoppingTaskId: string;
  requestKey: string;
  productId: string;
  productName: string;
  executeAt: string;
  status: FlashSaleStatus;
  price: FlashSalePrice;
  operationToken: string | null;
  operationStartedAt: string | null;
  orderGroupId: string | null;
  errorCode: string | null;
  revision: number;
};

// Constructed only by the reservation application after verifying the persisted binding.
export type FlashSaleSettlement = {
  userid: string;
  cartId: string;
  shoppingTaskId: string;
  executeAt: string;
};
