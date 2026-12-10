import {
  halfLifeDays,
  INITIAL_STABILITY_DAYS,
  instantsWithEvents,
  medianHalfLifeAt,
  retentionSeries,
  reviewEventsBetween,
  type RetentionPoint,
  type ReviewEvent,
} from '../../domain/retention';
import {
  DAY_MS,
  localDayKey,
  startOfNextLocalDay,
  toIso,
  toMs,
  type IsoInstant,
} from '../../domain/time';
import type { CardRepository } from '../ports/CardRepository';
import type { Clock } from '../ports/Clock';

export const DEFAULT_SAMPLES = 160;
/** How far past now the curve is projected, assuming no further reviews. */
export const PROJECTION_DAYS = 7;
/**
 * Above this many captures + reviews, events are no longer sampled individually. Each one moves
 * the mean by 1/N, so at that size they are invisible anyway, and sampling stays fast.
 */
export const MAX_SHARP_EVENTS = 300;
export const MAX_DAILY_ROWS = 90;

export interface DailyRetention {
  /** Local calendar day, `YYYY-MM-DD`. */
  readonly day: string;
  /** The instant measured: the end of that day, or now for today. */
  readonly at: IsoInstant;
  readonly retention: number | null;
  readonly cardCount: number;
}

export interface RetentionSummary {
  readonly cardCount: number;
  readonly reviewCount: number;
  /** Mean estimated retention across all cards, now. */
  readonly retentionNow: number;
  /** The typical (median) card's estimated half-life now, in days. */
  readonly halfLifeNowDays: number;
  /** Every card's half-life at the moment of capture, in days. */
  readonly halfLifeAtCaptureDays: number;
}

/** Everything the Curve screen shows. All of it is a MODEL (ADR 0002), not a measurement. */
export interface RetentionSeries {
  readonly now: IsoInstant;
  /** Mean estimated retention from the first capture to `now` + PROJECTION_DAYS, oldest first. */
  readonly points: readonly RetentionPoint[];
  /** Reviews from the first capture until now, for marking on the chart. */
  readonly events: readonly ReviewEvent[];
  /** Distinct capture instants after the first, oldest first: new cards lift the average. */
  readonly captures: readonly IsoInstant[];
  /** One row per local day (the most recent MAX_DAILY_ROWS), for the table view. */
  readonly daily: readonly DailyRetention[];
  /** Null for an empty library. */
  readonly summary: RetentionSummary | null;
}

export interface GetRetentionSeriesDeps {
  readonly cards: CardRepository;
  readonly clock: Clock;
}

export function makeGetRetentionSeries(deps: GetRetentionSeriesDeps) {
  return async function getRetentionSeries(samples = DEFAULT_SAMPLES): Promise<RetentionSeries> {
    const now = deps.clock.now();
    const zone = deps.clock.zoneOffset;
    const cards = await deps.cards.list();
    if (cards.length === 0) {
      return { now: toIso(now), points: [], events: [], captures: [], daily: [], summary: null };
    }

    const firstMs = Math.min(...cards.map((c) => toMs(c.createdAt)));
    const from = new Date(firstMs);
    const to = new Date(Math.max(now.getTime(), firstMs) + PROJECTION_DAYS * DAY_MS);
    const events = reviewEventsBetween(cards, from, now);

    const eventInstants = [
      ...cards.map((c) => new Date(c.createdAt)),
      ...events.map((e) => new Date(e.at)),
    ];
    const instants = instantsWithEvents(
      from,
      to,
      samples,
      eventInstants.length <= MAX_SHARP_EVENTS ? eventInstants : [],
    );

    // The end of each local day since the first capture, then now for today.
    const dayEnds: Date[] = [];
    for (let t = startOfNextLocalDay(from, zone); t <= now; t = startOfNextLocalDay(t, zone)) {
      dayEnds.push(t);
    }
    const dailyInstants = [...dayEnds, now].slice(-MAX_DAILY_ROWS);
    const daily = retentionSeries(cards, dailyInstants).map((point, i) => {
      const instant = dailyInstants[i] ?? now;
      const isToday = i === dailyInstants.length - 1;
      // A day's row is measured at its last moment, which belongs to that day.
      const day = localDayKey(isToday ? instant : new Date(instant.getTime() - 1), zone);
      return { day, ...point };
    });

    const captures = [...new Set(cards.map((c) => c.createdAt))]
      .filter((at) => toMs(at) > firstMs)
      .sort((a, b) => toMs(a) - toMs(b));

    const [nowPoint] = retentionSeries(cards, [now]);
    return {
      now: toIso(now),
      points: retentionSeries(cards, instants),
      events,
      captures,
      daily,
      summary: {
        cardCount: cards.length,
        reviewCount: cards.reduce((n, c) => n + c.history.length, 0),
        retentionNow: nowPoint?.retention ?? 0,
        halfLifeNowDays: medianHalfLifeAt(cards, now) ?? halfLifeDays(INITIAL_STABILITY_DAYS),
        halfLifeAtCaptureDays: halfLifeDays(INITIAL_STABILITY_DAYS),
      },
    };
  };
}

export type GetRetentionSeries = ReturnType<typeof makeGetRetentionSeries>;
