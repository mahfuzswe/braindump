import type { TransactionRunner } from '../../../application/ports/TransactionRunner';
import type { EbbDatabase } from './db';

/** One read-write transaction over every table: all writes inside `work` commit or none do. */
export class DexieTransactionRunner implements TransactionRunner {
  constructor(private readonly db: EbbDatabase) {}

  run<T>(work: () => Promise<T>): Promise<T> {
    return this.db.transaction('rw', this.db.sources, this.db.cards, work);
  }
}
