import type { ShoppingTaskQuoteGuard } from "@/lib/ports/shopping-task-quote";

type UseCase<TInput, TResult> = (input: TInput) => Promise<TResult>;

export function createCommerceUseCases<
  TReconcileInput,
  TReconcileResult,
  TQuoteInput,
  TQuoteResult,
  TOrderInput extends { userid: string; quoteId: string },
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
    submitOrder: async (input: TOrderInput) => {
      await dependencies.taskQuoteGuard.assertNotTaskQuote(input.userid, input.quoteId);
      return dependencies.submitOrder(input);
    },
    assertNotTaskQuote: dependencies.taskQuoteGuard.assertNotTaskQuote,
  };
}
