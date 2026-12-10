/** Runs repository work atomically: either every write inside `work` lands, or none does. */
export interface TransactionRunner {
  run<T>(work: () => Promise<T>): Promise<T>;
}
