import { PaymentLinkError } from "./errors";

export function assertLinkId(linkId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(linkId)) throw new PaymentLinkError("INVALID_PAYMENT_LINK_REQUEST");
}

export function assertLinkRequest(input: { productId: string; quantity: number; linkId?: string }) {
  if (
    !/^[A-Za-z0-9._-]{1,100}$/.test(input.productId) ||
    !Number.isSafeInteger(input.quantity) ||
    input.quantity < 1 ||
    input.quantity > 99
  )
    throw new PaymentLinkError("INVALID_PAYMENT_LINK_REQUEST");
  if (input.linkId) assertLinkId(input.linkId);
}

export function assertLinkToken(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new PaymentLinkError("PAYMENT_LINK_NOT_FOUND");
}

export function assertLinkOrder(input: { paymentPassword: string; idempotencyKey: string }) {
  if (
    !input.paymentPassword ||
    input.paymentPassword.length > 128 ||
    !/^[A-Za-z0-9._:-]{1,128}$/.test(input.idempotencyKey)
  )
    throw new PaymentLinkError("INVALID_PAYMENT_LINK_ORDER");
}

export function assertLinkBinding(
  record: { userid: string; productId: string; quantity: number; deletedAt: string | null },
  input: { userid: string; productId: string; quantity: number }
) {
  if (
    record.userid !== input.userid ||
    record.productId !== input.productId ||
    record.quantity !== input.quantity
  )
    throw new PaymentLinkError("INVALID_PAYMENT_LINK_REQUEST");
  if (record.deletedAt) throw new PaymentLinkError("PAYMENT_LINK_NOT_FOUND");
}
