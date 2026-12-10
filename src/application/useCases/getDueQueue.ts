import { dueQueue } from '../../domain/dueness';
import type { Card, IsoInstant, Source } from '../../domain/types';
import type { CardRepository } from '../ports/CardRepository';
import type { Clock } from '../ports/Clock';
import type { SourceRepository } from '../ports/SourceRepository';

export interface DueItem {
  readonly card: Card;
  /** The source it came from; null only if the source is missing. */
  readonly source: Source | null;
}

export interface DueQueue {
  /** Cards due by the end of today (local), most overdue first. */
  readonly due: readonly DueItem[];
  /** When the next card not yet due returns, for the empty state; null if there is none. */
  readonly nextDueAt: IsoInstant | null;
}

export interface GetDueQueueDeps {
  readonly cards: CardRepository;
  readonly sources: SourceRepository;
  readonly clock: Clock;
}

export function makeGetDueQueue(deps: GetDueQueueDeps) {
  return async function getDueQueue(): Promise<DueQueue> {
    const now = deps.clock.now();
    const [cards, sources] = await Promise.all([deps.cards.list(), deps.sources.list()]);
    const due = dueQueue(cards, now, deps.clock.zoneOffset);
    const dueIds = new Set(due.map((c) => c.id));
    const sourceById = new Map(sources.map((s) => [s.id, s]));

    let nextDueAt: IsoInstant | null = null;
    for (const card of cards) {
      if (!dueIds.has(card.id) && (nextDueAt === null || card.nextReviewAt < nextDueAt)) {
        nextDueAt = card.nextReviewAt; // canonical UTC ISO strings sort in time order
      }
    }
    return {
      due: due.map((card) => ({ card, source: sourceById.get(card.sourceId) ?? null })),
      nextDueAt,
    };
  };
}

export type GetDueQueue = ReturnType<typeof makeGetDueQueue>;
