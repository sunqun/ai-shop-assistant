declare const transactionBrand: unique symbol;

export interface TransactionContext {
  readonly [transactionBrand]: true;
}

export interface TransactionPort {
  run<T>(work: (context: TransactionContext) => Promise<T>): Promise<T>;
  read<T>(work: (context: TransactionContext) => Promise<T>): Promise<T>;
}
