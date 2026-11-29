import { request, type RequestResult } from "@/lib/auth/auth-retry";
import type { PaymentLinkView } from "../types";

export async function listPaymentLinksRequest(): Promise<RequestResult<PaymentLinkView[]>> {
  const result = await request<{ links?: PaymentLinkView[] }>("/api/v1/assistant/payment-links");
  if (!result.success) return result;
  return { success: true, data: Array.isArray(result.data.links) ? result.data.links : [] };
}

export async function createPaymentLinkRequest(
  productId: string,
  quantity: number,
): Promise<RequestResult<PaymentLinkView>> {
  const result = await request<{ link: PaymentLinkView }>("/api/v1/assistant/payment-links", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ productId, quantity }),
  });
  if (!result.success) return result;
  return { success: true, data: result.data.link };
}

export function deletePaymentLinkRequest(linkId: string): Promise<RequestResult<void>> {
  return request<void>(`/api/v1/assistant/payment-links/${encodeURIComponent(linkId)}`, {
    method: "DELETE",
  });
}
