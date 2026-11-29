import type { ShoppingTaskQuoteGuard } from "@/lib/ports/shopping-task-quote";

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
  taskQuoteGuard: ShoppingTaskQuoteGuard;
}) {
  return {
    reconcile: dependencies.reconcile,
    quote: dependencies.quote,
    submitOrder: dependencies.submitOrder,
    assertNotTaskQuote: dependencies.taskQuoteGuard.assertNotTaskQuote,
  };
}
