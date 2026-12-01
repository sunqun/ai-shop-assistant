import { request } from "@/lib/client/request";
import type { FlashSaleReservation } from "@/contracts/flash-sale";

export function listFlashSaleReservations() {
  return request<{ reservations: FlashSaleReservation[] }>("/api/v1/assistant/flash-sale", {
    cache: "no-store",
  }, { retryOnUnauthorized: false, errorHandling: "caller" });
}

export function cancelFlashSaleReservation(id: string) {
  return request<{ reservation: FlashSaleReservation }>(
    `/api/v1/assistant/flash-sale/${encodeURIComponent(id)}/cancel`, { method: "POST" },
    { retryOnUnauthorized: false, errorHandling: "caller" });
}
