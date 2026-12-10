import {
  retentionSeries,
  reviewEventsBetween,
  sampleInstants,
  type RetentionPoint,
  type ReviewEvent,
} from '../../domain/retention';
import { DAY_MS, toMs } from '../../domain/time';
import type { CardRepository } from '../ports/CardRepository';
import type { Clock } from '../ports/Clock';

export const DEFAULT_SAMPLES = 120;

export interface RetentionSeries {
  /** Estimated (modelled) mean retention, oldest first. Empty for an empty library. */
  readonly points: readonly RetentionPoint[];
  /** Reviews within the same range, for marking on the chart. */
  readonly events: readonly ReviewEvent[];
}

export interface GetRetentionSeriesDeps {
  readonly cards: CardRepository;
  readonly clock: Clock;
}

/**
 * The estimated retention curve from the first capture until now. If the library is less than a
 * day old the range extends a day past the first capture, so there is always a curve to draw.
 */
export function makeGetRetentionSeries(deps: GetRetentionSeriesDeps) {
  return async function getRetentionSeries(samples = DEFAULT_SAMPLES): Promise<RetentionSeries> {
    const cards = await deps.cards.list();
    if (cards.length === 0) return { points: [], events: [] };

    const firstMs = Math.min(...cards.map((c) => toMs(c.createdAt)));
    const from = new Date(firstMs);
    const to = new Date(Math.max(deps.clock.now().getTime(), firstMs + DAY_MS));
    return {
      points: retentionSeries(cards, sampleInstants(from, to, samples)),
      events: reviewEventsBetween(cards, from, to),
    };
  };
}

export type GetRetentionSeries = ReturnType<typeof makeGetRetentionSeries>;
