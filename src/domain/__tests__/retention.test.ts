import { describe, expect, it } from 'vitest';
import {
  cardRetentionAt,
  halfLifeDays,
  INITIAL_STABILITY_DAYS,
  instantsWithEvents,
  medianHalfLifeAt,
  memoryStateAt,
  retention,
  retentionSeries,
  reviewEventsBetween,
  sampleInstants,
  stabilityAfter,
} from '../retention';
import { applyReview } from '../schedule';
import { asIsoInstant, DAY_MS } from '../time';
import type { Card, Review } from '../types';
import { makeCard, plusDays, plusHours, T0, UTC } from './fixtures';

const review = (
  grade: Review['grade'],
  at: string,
  dueAt: string,
  early = Date.parse(at) < Date.parse(dueAt),
): Review => ({
  at: asIsoInstant(at),
  dueAt: asIsoInstant(dueAt),
  grade,
  stepBefore: 0,
  stepAfter: 0,
  early,
});

/** Grades on time, returning the card and the retention it had just before each review. */
function climb(card: Card, times: number): { card: Card; atDue: number[] } {
  let c = card;
  const atDue: number[] = [];
  for (let i = 0; i < times; i++) {
    const due = new Date(c.nextReviewAt);
    atDue.push(cardRetentionAt(c, due) ?? Number.NaN);
    c = applyReview(c, 'got_it', due, UTC);
  }
  return { card: c, atDue };
}

describe('R(t) = exp(-t / S)', () => {
  it('is 1 at the moment of an event', () => {
    expect(retention(0, 1)).toBe(1);
  });
  it('is 1/e after one stability period', () => {
    expect(retention(3 * DAY_MS, 3)).toBeCloseTo(Math.exp(-1));
  });
  it('decays monotonically', () => {
    const values = [0, 1, 2, 5, 10].map((d) => retention(d * DAY_MS, 2));
    expect([...values].sort((a, b) => b - a)).toEqual(values);
  });
  it('rejects negative elapsed time and non-positive stability', () => {
    expect(() => retention(-1, 1)).toThrow(RangeError);
    expect(() => retention(0, 0)).toThrow(RangeError);
  });
});

describe('stability', () => {
  const due = '2026-12-11T09:00:00.000Z';
  it('grows ×2.5 on an on-time got it', () => {
    expect(stabilityAfter(2, review('got_it', due, due))).toBe(5);
  });
  it('grows ×1.3 on an on-time hazy', () => {
    expect(stabilityAfter(2, review('hazy', due, due))).toBeCloseTo(2.6);
  });
  it('grows on a late review too', () => {
    expect(stabilityAfter(2, review('got_it', '2026-12-20T09:00:00.000Z', due))).toBe(5);
  });
  it('resets to one day on forgot', () => {
    expect(stabilityAfter(40, review('forgot', due, due))).toBe(INITIAL_STABILITY_DAYS);
  });
  it('does not grow on an early review (cramming does not count)', () => {
    expect(stabilityAfter(2, review('got_it', '2026-12-10T12:00:00.000Z', due))).toBe(2);
    expect(stabilityAfter(2, review('hazy', '2026-12-10T12:00:00.000Z', due))).toBe(2);
  });
  it('follows the early flag recorded at review time, not the raw timestamps', () => {
    // Reviewed on the morning of its due day, before the exact due time: on time under ADR 0006.
    const sameDay = review('got_it', '2026-12-11T07:00:00.000Z', due, false);
    expect(stabilityAfter(2, sameDay)).toBe(5);
  });
});

describe('a single card', () => {
  it('has no retention before it was captured', () => {
    expect(cardRetentionAt(makeCard(), plusHours(T0, -1))).toBeNull();
  });

  it('starts at 1 and falls to about 37% after a day (Ebbinghaus: ~70% gone)', () => {
    const card = makeCard();
    expect(cardRetentionAt(card, T0)).toBe(1);
    expect(cardRetentionAt(card, plusDays(T0, 1))).toBeCloseTo(0.368, 3);
  });

  it('snaps back to 1 at each review', () => {
    const graded = applyReview(makeCard(), 'got_it', plusDays(T0, 1), UTC);
    expect(cardRetentionAt(graded, plusDays(T0, 1))).toBe(1);
  });

  it('ignores reviews that happen after the instant asked about', () => {
    const graded = applyReview(makeCard(), 'got_it', plusDays(T0, 1), UTC);
    expect(cardRetentionAt(graded, plusHours(T0, 12))).toBe(
      cardRetentionAt(makeCard(), plusHours(T0, 12)),
    );
    expect(memoryStateAt(graded, plusHours(T0, 12).getTime())?.stabilityDays).toBe(1);
  });

  it('flattens: decay between returns slows as the ladder is climbed', () => {
    const { atDue } = climb(makeCard(), 6);
    // Retention just before each review, as in ADR 0002.
    expect(atDue.map((r) => Number(r.toFixed(2)))).toEqual([0.37, 0.3, 0.33, 0.41, 0.46, 0.74]);
    // Retention one week after the last review is far higher than one week after capture.
    const { card } = climb(makeCard(), 6);
    const lastReview = new Date(card.history.at(-1)?.at ?? '');
    expect(cardRetentionAt(card, plusDays(lastReview, 7))).toBeGreaterThan(0.9);
    expect(cardRetentionAt(makeCard(), plusDays(T0, 7))).toBeLessThan(0.001);
  });

  it('falls back to the steep curve after a forgot', () => {
    const { card } = climb(makeCard(), 4);
    const due = new Date(card.nextReviewAt);
    const forgot = applyReview(card, 'forgot', due, UTC);
    expect(cardRetentionAt(forgot, plusDays(due, 1))).toBeCloseTo(Math.exp(-1));
  });
});

describe('retentionSeries', () => {
  const instants = sampleInstants(T0, plusDays(T0, 2), 3);

  it('is null at every point for an empty library', () => {
    expect(retentionSeries([], instants)).toEqual(
      instants.map((d) => ({ at: d.toISOString(), retention: null, cardCount: 0 })),
    );
  });

  it('averages across the cards that existed at each instant', () => {
    const early = makeCard(T0);
    const late = makeCard(plusDays(T0, 1));
    const [p0, p1, p2] = retentionSeries([early, late], instants);
    expect(p0).toMatchObject({ retention: 1, cardCount: 1 });
    expect(p1?.cardCount).toBe(2);
    expect(p1?.retention).toBeCloseTo((Math.exp(-1) + 1) / 2);
    expect(p2?.retention).toBeCloseTo((Math.exp(-2) + Math.exp(-1)) / 2);
  });

  it('returns nothing for no instants', () => {
    expect(retentionSeries([makeCard()], [])).toEqual([]);
  });
});

describe('sampleInstants', () => {
  it('spaces instants evenly, including both ends', () => {
    expect(
      sampleInstants(T0, plusDays(T0, 2), 5).map((d) => (d.getTime() - T0.getTime()) / DAY_MS),
    ).toEqual([0, 0.5, 1, 1.5, 2]);
  });
  it('rejects fewer than two samples or an empty range', () => {
    expect(() => sampleInstants(T0, plusDays(T0, 1), 1)).toThrow(RangeError);
    expect(() => sampleInstants(T0, T0, 5)).toThrow(RangeError);
  });
});

describe('instantsWithEvents', () => {
  const ms = (ds: Date[]) => ds.map((d) => d.getTime() - T0.getTime());

  it('adds the instant before and at each event to the even samples, sorted and unique', () => {
    const out = instantsWithEvents(T0, plusDays(T0, 2), 3, [plusDays(T0, 0.5), plusDays(T0, 1)]);
    const day = DAY_MS;
    expect(ms(out)).toEqual([0, day / 2 - 1, day / 2, day - 1, day, 2 * day]);
  });

  it('drops events outside the range', () => {
    const out = instantsWithEvents(T0, plusDays(T0, 1), 2, [plusDays(T0, -1), plusDays(T0, 5)]);
    expect(out).toHaveLength(2);
  });

  it('draws a review as a sharp snap back to 1', () => {
    const graded = applyReview(makeCard(), 'got_it', plusDays(T0, 1), UTC);
    const series = retentionSeries(
      [graded],
      instantsWithEvents(T0, plusDays(T0, 2), 3, [plusDays(T0, 1)]),
    );
    const justBefore = series[1]?.retention ?? 0;
    const at = series[2]?.retention ?? 0;
    expect(justBefore).toBeCloseTo(Math.exp(-1), 3);
    expect(at).toBe(1);
  });
});

describe('half-life', () => {
  it('is S × ln 2: a new card halves in about 17 hours', () => {
    expect(halfLifeDays(1) * 24).toBeCloseTo(16.6, 1);
  });

  it('is null for an empty library', () => {
    expect(medianHalfLifeAt([], T0)).toBeNull();
  });

  it('takes the median across cards that existed then, ignoring later ones', () => {
    const fresh = makeCard(); // S = 1
    const once = applyReview(makeCard(), 'got_it', plusDays(T0, 1), UTC); // S = 2.5
    let twice = applyReview(makeCard(), 'got_it', plusDays(T0, 1), UTC);
    twice = applyReview(twice, 'got_it', new Date(twice.nextReviewAt), UTC); // S = 6.25
    const later = makeCard(plusDays(T0, 100));
    const at = plusDays(T0, 10);
    expect(medianHalfLifeAt([fresh, once, twice, later], at)).toBeCloseTo(2.5 * Math.LN2);
    expect(medianHalfLifeAt([fresh, once], at)).toBeCloseTo(1.75 * Math.LN2);
  });
});

describe('reviewEventsBetween', () => {
  it('is empty for an empty library', () => {
    expect(reviewEventsBetween([], T0, plusDays(T0, 9))).toEqual([]);
  });

  it('lists reviews in the range, inclusive, in time order across cards', () => {
    const a = climb(makeCard(T0, { id: 'a' }), 2).card; // reviews at +1d, +4d
    const b = applyReview(makeCard(plusHours(T0, 1), { id: 'b' }), 'hazy', plusDays(T0, 2), UTC); // +2d
    const events = reviewEventsBetween([a, b], plusDays(T0, 1), plusDays(T0, 3));
    expect(events.map((e) => [e.cardId, e.grade])).toEqual([
      ['a', 'got_it'],
      ['b', 'hazy'],
    ]);
  });
});
