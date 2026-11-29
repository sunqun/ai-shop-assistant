import type { Reservation } from "@/lib/domain/commerce/models";

export function reservationReleaseStatus(
  reservation: Reservation,
  cartId: string,
  now: number
): "EXPIRED" | "RELEASED" | null {
  if (reservation.status !== "ACTIVE") return null;
  if (reservation.expiresAt !== null && Date.parse(reservation.expiresAt) <= now) return "EXPIRED";
  return reservation.cartId === cartId ? "RELEASED" : null;
}
