/**
 * An ESTIMATE of retention for the Curve screen — a model, not a measurement.
 * See docs/adr/0002-retention-model.md.
 *
 *   R(t) = exp(-t / S)
 *
 * t is time since the card's last event (capture or review); S is its stability in days.
 */
import { DAY_MS, toIso, toMs, type IsoInstant } from './time';
import type { Card, Grade, Review } from './types';

export const INITIAL_STABILITY_DAYS = 1;
/** Stability multiplier for an on-time (or late) review. `forgot` resets instead. */
export const STABILITY_GROWTH: Readonly<Record<Exclude<Grade, 'forgot'>, number>> = {
  hazy: 1.3,
  got_it: 2.5,
};

/** Stability after a review. Early reviews never grow it; `forgot` resets it. */
export function stabilityAfter(stabilityDays: number, review: Review): number {
  if (review.grade === 'forgot') return INITIAL_STABILITY_DAYS;
  return review.early ? stabilityDays : stabilityDays * STABILITY_GROWTH[review.grade];
}

/** R(t) = exp(-t / S). */
export function retention(elapsedMs: number, stabilityDays: number): number {
  if (elapsedMs < 0) throw new RangeError('Elapsed time cannot be negative');
  if (!(stabilityDays > 0)) throw new RangeError('Stability must be positive');
  return Math.exp(-elapsedMs / (stabilityDays * DAY_MS));
}

export interface MemoryState {
  /** Instant (ms) of the last event at or before the query time. */
  readonly sinceMs: number;
  readonly stabilityDays: number;
}

/** The card's modelled memory state at `atMs`, or null if it had not been captured yet. */
export function memoryStateAt(card: Card, atMs: number): MemoryState | null {
  let sinceMs = toMs(card.createdAt);
  if (atMs < sinceMs) return null;
  let stabilityDays = INITIAL_STABILITY_DAYS;
  for (const review of card.history) {
    const reviewMs = toMs(review.at);
    if (reviewMs > atMs) break; // history is chronological (enforced by applyReview)
    stabilityDays = stabilityAfter(stabilityDays, review);
    sinceMs = reviewMs;
  }
  return { sinceMs, stabilityDays };
}

/** Estimated retention of one card at an instant, or null before it existed. */
export function cardRetentionAt(card: Card, at: Date): number | null {
  const atMs = at.getTime();
  const state = memoryStateAt(card, atMs);
  return state ? retention(atMs - state.sinceMs, state.stabilityDays) : null;
}

export interface RetentionPoint {
  readonly at: IsoInstant;
  /** Mean estimated retention across cards that existed then; null if there were none. */
  readonly retention: number | null;
  readonly cardCount: number;
}

/**
 * A card's memory states as a list: one entry per event (capture, then each review), each
 * holding the stability from that instant on. Parsed once, so a series does not re-read every
 * timestamp at every sample.
 */
function timelineOf(card: Card): MemoryState[] {
  const states: MemoryState[] = [
    { sinceMs: toMs(card.createdAt), stabilityDays: INITIAL_STABILITY_DAYS },
  ];
  let stabilityDays = INITIAL_STABILITY_DAYS;
  for (const review of card.history) {
    stabilityDays = stabilityAfter(stabilityDays, review);
    states.push({ sinceMs: toMs(review.at), stabilityDays });
  }
  return states;
}

/** The last state at or before `atMs` (states are chronological), or null before capture. */
function stateAt(states: readonly MemoryState[], atMs: number): MemoryState | null {
  let lo = 0;
  let hi = states.length - 1;
  let found: MemoryState | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const state = states[mid];
    if (state && state.sinceMs <= atMs) {
      found = state;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

/** Mean estimated retention across all cards at each given instant. */
export function retentionSeries(
  cards: readonly Card[],
  instants: readonly Date[],
): RetentionPoint[] {
  const timelines = cards.map(timelineOf);
  return instants.map((instant) => {
    const atMs = instant.getTime();
    let sum = 0;
    let cardCount = 0;
    for (const states of timelines) {
      const state = stateAt(states, atMs);
      if (state) {
        sum += Math.exp(-(atMs - state.sinceMs) / (state.stabilityDays * DAY_MS));
        cardCount += 1;
      }
    }
    return { at: toIso(instant), retention: cardCount ? sum / cardCount : null, cardCount };
  });
}

/** `count` evenly spaced instants from `from` to `to`, both included. */
export function sampleInstants(from: Date, to: Date, count: number): Date[] {
  const start = from.getTime();
  const span = to.getTime() - start;
  if (!Number.isInteger(count) || count < 2) throw new RangeError('Need at least two samples');
  if (!(span > 0)) throw new RangeError('`to` must be after `from`');
  return Array.from({ length: count }, (_, i) => new Date(start + (span * i) / (count - 1)));
}

/**
 * Evenly spaced instants, plus — for every event — the instant just before it and the event
 * itself, so a snap back to 1.0 draws as a vertical edge instead of being smoothed away between
 * samples. Sorted, de-duplicated, and clipped to [from, to].
 */
export function instantsWithEvents(
  from: Date,
  to: Date,
  count: number,
  events: readonly Date[],
): Date[] {
  const lo = from.getTime();
  const hi = to.getTime();
  const ms = new Set(sampleInstants(from, to, count).map((d) => d.getTime()));
  for (const event of events) {
    const t = event.getTime();
    if (t - 1 >= lo && t - 1 <= hi) ms.add(t - 1);
    if (t >= lo && t <= hi) ms.add(t);
  }
  return [...ms].sort((a, b) => a - b).map((t) => new Date(t));
}

/** The time for modelled retention to halve at a given stability: S × ln 2. */
export function halfLifeDays(stabilityDays: number): number {
  return stabilityDays * Math.LN2;
}

/**
 * The median modelled half-life, in days, across cards that existed at `at` — the "typical card".
 * Median, not mean, so a few long-kept cards cannot flatter the figure. Null with no cards.
 */
export function medianHalfLifeAt(cards: readonly Card[], at: Date): number | null {
  const atMs = at.getTime();
  const lives = cards
    .map((card) => memoryStateAt(card, atMs))
    .filter((s): s is MemoryState => s !== null)
    .map((s) => halfLifeDays(s.stabilityDays))
    .sort((a, b) => a - b);
  if (lives.length === 0) return null;
  const mid = Math.floor(lives.length / 2);
  const upper = lives[mid] ?? 0;
  return lives.length % 2 === 1 ? upper : ((lives[mid - 1] ?? 0) + upper) / 2;
}

export interface ReviewEvent {
  readonly at: IsoInstant;
  readonly cardId: string;
  readonly grade: Grade;
}

/** Every review between `from` and `to` (inclusive), in time order — the chart's markers. */
export function reviewEventsBetween(cards: readonly Card[], from: Date, to: Date): ReviewEvent[] {
  const lo = from.getTime();
  const hi = to.getTime();
  const events: ReviewEvent[] = [];
  for (const card of cards) {
    for (const r of card.history) {
      const t = toMs(r.at);
      if (t >= lo && t <= hi) events.push({ at: r.at, cardId: card.id, grade: r.grade });
    }
  }
  return events.sort((a, b) => toMs(a.at) - toMs(b.at));
}
