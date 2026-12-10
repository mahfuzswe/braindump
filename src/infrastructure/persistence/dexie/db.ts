import { Dexie, type EntityTable } from 'dexie';
import type { Card, Source } from '../../../domain/types';
import { addEarlyFlagToReviews } from './migrations';

/** Still 'ebb', the app's first name: renaming it would orphan every stored card (ADR 0009). */
export const DB_NAME = 'ebb';

/**
 * The user's only copy of their data. Schema rules (ADR 0003):
 * - Every change is a NEW `this.version(n)` with an `upgrade()` that transforms existing rows.
 * - Never edit or delete an earlier version block.
 * - Never drop a table that holds user data.
 *
 * Only indexed fields are listed in `stores()`; every other field is stored as-is.
 */
export class EbbDatabase extends Dexie {
  declare sources: EntityTable<Source, 'id'>;
  declare cards: EntityTable<Card, 'id'>;

  constructor(name: string = DB_NAME) {
    super(name);

    // v1 — initial schema. nextReviewAt is a canonical UTC ISO string, so it sorts in time order.
    this.version(1).stores({
      sources: 'id, createdAt',
      cards: 'id, sourceId, nextReviewAt, createdAt',
    });

    // v2 — reviews record `early` (ADR 0006). Indexes unchanged; rows backfilled.
    this.version(2)
      .stores({
        sources: 'id, createdAt',
        cards: 'id, sourceId, nextReviewAt, createdAt',
      })
      .upgrade((tx) => tx.table('cards').toCollection().modify(addEarlyFlagToReviews));
  }
}
