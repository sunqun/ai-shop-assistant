export class CartServiceError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}

export class QuoteServiceError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}

export class OrderServiceError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}
