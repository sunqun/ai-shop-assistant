type UseCase<TInput, TResult> = (input: TInput) => Promise<TResult>;

export function createCommerceUseCases<
  TReconcileInput,
  TReconcileResult,
  TQuoteInput,
  TQuoteResult,
  TOrderInput,
  TOrderResult,
>(dependencies: {
  reconcile: UseCase<TReconcileInput, TReconcileResult>;
  quote: UseCase<TQuoteInput, TQuoteResult>;
  submitOrder: UseCase<TOrderInput, TOrderResult>;
}) {
  return {
    reconcile: dependencies.reconcile,
    quote: dependencies.quote,
    submitOrder: dependencies.submitOrder,
  };
}
