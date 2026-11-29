export class PaymentLinkError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}
