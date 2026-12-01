export type FlashSaleReservation = {
  reservationId: string;
  revision: number;
  product: { id: string; name: string; price: number; currency: "TWD" };
  quantity: 1;
  executeAt: string;
  serverTime: string;
  status: "scheduled" | "processing" | "ordered" | "canceled" | "sold_out" | "price_changed" | "failed";
  price: {
    subtotalMinor: number;
    discountMinor: number;
    shippingMinor: number;
    totalDueMinor: number;
  };
  orderGroupId: string | null;
  message: string;
  canCancel: boolean;
};
