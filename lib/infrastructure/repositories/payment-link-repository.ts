import {
  createPaymentLink,
  deletePaymentLink,
  getPaymentLink,
  listPaymentLinks,
  submitPaymentLinkOrder,
} from "@/lib/repository/payment-link-service";
import type {
  CreatePaymentLinkInput,
  PaymentLinkRepository,
} from "@/lib/ports/repositories/payment-link-repository";

export const paymentLinkRepository: PaymentLinkRepository = {
  create: (input: CreatePaymentLinkInput) => createPaymentLink(input),
  list: (userid) => listPaymentLinks(userid),
  delete: (userid, linkId) => deletePaymentLink(userid, linkId),
  get: (token) => getPaymentLink(token),
  submitOrder: (input) => submitPaymentLinkOrder(input),
};
