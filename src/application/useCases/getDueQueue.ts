import { dueQueue } from '../../domain/dueness';
import type { Card, IsoInstant } from '../../domain/types';
import type { CardRepository } from '../ports/CardRepository';
import type { Clock } from '../ports/Clock';

export interface DueQueue {
  /** Cards due now, most overdue first. */
  readonly due: readonly Card[];
  /** When the next not-yet-due card returns, for the empty state; null if there are no cards. */
  readonly nextDueAt: IsoInstant | null;
}

export interface GetDueQueueDeps {
  readonly cards: CardRepository;
  readonly clock: Clock;
}

export function makeGetDueQueue(deps: GetDueQueueDeps) {
  return async function getDueQueue(): Promise<DueQueue> {
    const now = deps.clock.now();
    const all = await deps.cards.list();
    const due = dueQueue(all, now);
    const dueIds = new Set(due.map((c) => c.id));
    let nextDueAt: IsoInstant | null = null;
    for (const card of all) {
      if (!dueIds.has(card.id) && (nextDueAt === null || card.nextReviewAt < nextDueAt)) {
        nextDueAt = card.nextReviewAt; // canonical UTC ISO strings sort in time order
      }
    }
    return { due, nextDueAt };
  };
}

export type GetDueQueue = ReturnType<typeof makeGetDueQueue>;
