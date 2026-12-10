import { describe, expect, it } from 'vitest';
import { dueQueue, groupByLocalDay, isDue } from '../dueness';
import { applyReview, nextReviewAt } from '../schedule';
import { toIso, type ZoneOffset } from '../time';
import type { Card } from '../types';
import { at, makeCard, plusDays, T0 } from './fixtures';

const UTC: ZoneOffset = () => 0;
/** Fixed UTC−5, no DST. */
const NEW_YORK_WINTER: ZoneOffset = () => -300;
/** London: GMT until 01:00 UTC on 29 Mar 2026, then BST (UTC+1). */
const LONDON_SPRING_2026: ZoneOffset = (d) =>
  d.getTime() >= Date.parse('2026-03-29T01:00:00.000Z') ? 60 : 0;

const dueAt = (iso: string, id: string): Card => ({
  ...makeCard(T0, { id }),
  nextReviewAt: toIso(at(iso)),
});

describe('isDue (due by the end of the local day — ADR 0006)', () => {
  const card = makeCard(); // captured Thu 10 Dec 09:00Z, due Fri 11 Dec 09:00Z

  it('is not due straight after capture', () => {
    expect(isDue(card, T0, UTC)).toBe(false);
  });
  it('is not due a moment before the local day it falls on', () => {
    expect(isDue(card, at('2026-12-10T23:59:59.999Z'), UTC)).toBe(false);
  });
  it('is due from the first moment of that day, hours before its exact due time', () => {
    expect(isDue(card, at('2026-12-11T00:00:00.000Z'), UTC)).toBe(true);
  });
  it('is due at exactly its due time', () => {
    expect(isDue(card, plusDays(T0, 1), UTC)).toBe(true);
  });
  it('stays due however overdue it gets', () => {
    expect(isDue(card, plusDays(T0, 90), UTC)).toBe(true);
  });

  it('a card reviewed at 21:00 is due the next morning', () => {
    const evening = applyReview(
      makeCard(at('2026-12-09T08:00:00.000Z')),
      'forgot',
      at('2026-12-10T21:00:00.000Z'),
      UTC,
    );
    expect(evening.nextReviewAt).toBe('2026-12-11T21:00:00.000Z');
    expect(isDue(evening, at('2026-12-11T07:00:00.000Z'), UTC)).toBe(true);
  });

  it('uses the user’s local day, not the UTC day', () => {
    // Due 03:00Z on the 12th = 22:00 on the 11th in New York.
    const c = dueAt('2026-12-12T03:00:00.000Z', 'x');
    const elevenAmNewYork = at('2026-12-11T16:00:00.000Z');
    expect(isDue(c, elevenAmNewYork, NEW_YORK_WINTER)).toBe(true);
    expect(isDue(c, elevenAmNewYork, UTC)).toBe(false);
  });

  it('cuts off at the real local midnight on the day the clocks change', () => {
    // 29 Mar 2026 in London is 23 hours long; the next day starts at 23:00Z (00:00 BST).
    const c = dueAt('2026-03-29T23:30:00.000Z', 'x'); // 00:30 BST on the 30th
    expect(isDue(c, at('2026-03-29T22:59:00.000Z'), LONDON_SPRING_2026)).toBe(false);
    expect(isDue(c, at('2026-03-29T23:00:00.000Z'), LONDON_SPRING_2026)).toBe(true);
  });
});

describe('dueQueue', () => {
  it('is empty for an empty library', () => {
    expect(dueQueue([], T0, UTC)).toEqual([]);
  });

  it('is empty when nothing is due yet', () => {
    expect(dueQueue([makeCard(), makeCard()], T0, UTC)).toEqual([]);
  });

  it('contains only due cards, most overdue first', () => {
    const a = dueAt('2026-12-09T09:00:00.000Z', 'a');
    const b = dueAt('2026-12-01T09:00:00.000Z', 'b');
    const notYet = dueAt('2026-12-11T09:00:00.000Z', 'c');
    expect(dueQueue([a, notYet, b], T0, UTC).map((c) => c.id)).toEqual(['b', 'a']);
  });

  it('breaks ties by id so the order never shuffles', () => {
    const z = dueAt('2026-12-09T09:00:00.000Z', 'z');
    const m = dueAt('2026-12-09T09:00:00.000Z', 'm');
    const m2 = dueAt('2026-12-09T09:00:00.000Z', 'm');
    expect(dueQueue([z, m, m2], T0, UTC).map((c) => c.id)).toEqual(['m', 'm', 'z']);
  });

  it('drops a card once it is graded, until its next gap passes', () => {
    const card = makeCard();
    const now = plusDays(T0, 1);
    expect(dueQueue([card], now, UTC)).toHaveLength(1);
    const graded = applyReview(card, 'got_it', now, UTC);
    expect(dueQueue([graded], now, UTC)).toEqual([]);
    expect(dueQueue([graded], plusDays(now, 3), UTC)).toHaveLength(1);
  });

  it('does not mutate its input', () => {
    const cards = [dueAt('2026-12-09T09:00:00.000Z', 'b'), dueAt('2026-12-01T09:00:00.000Z', 'a')];
    const ids = cards.map((c) => c.id);
    dueQueue(cards, T0, UTC);
    expect(cards.map((c) => c.id)).toEqual(ids);
  });
});

describe('groupByLocalDay', () => {
  it('is empty for an empty library', () => {
    expect(groupByLocalDay([], UTC)).toEqual([]);
  });

  it('groups by the local calendar day of the next review, earliest first', () => {
    const cards = [
      dueAt('2026-12-12T10:00:00.000Z', 'later'),
      dueAt('2026-12-11T23:00:00.000Z', 'late-evening'),
      dueAt('2026-12-11T08:00:00.000Z', 'morning'),
    ];
    expect(groupByLocalDay(cards, UTC).map((g) => [g.day, g.cards.map((c) => c.id)])).toEqual([
      ['2026-12-11', ['morning', 'late-evening']],
      ['2026-12-12', ['later']],
    ]);
  });

  it('uses the local zone, not UTC, to decide the day', () => {
    // 03:00 UTC on the 12th is 22:00 on the 11th in New York.
    const card = dueAt('2026-12-12T03:00:00.000Z', 'x');
    expect(groupByLocalDay([card], UTC)[0]?.day).toBe('2026-12-12');
    expect(groupByLocalDay([card], NEW_YORK_WINTER)[0]?.day).toBe('2026-12-11');
  });

  describe('across a daylight-saving transition', () => {
    it('places instants on the correct side of the change', () => {
      // 23:30 UTC on 29 Mar is 00:30 BST on 30 Mar; the same clock time before the change is still the 28th.
      const before = dueAt('2026-03-28T23:30:00.000Z', 'before');
      const after = dueAt('2026-03-29T23:30:00.000Z', 'after');
      expect(groupByLocalDay([before, after], LONDON_SPRING_2026).map((g) => g.day)).toEqual([
        '2026-03-28',
        '2026-03-30',
      ]);
    });

    it('keeps a one-day gap at exactly 24 hours, so the wall-clock time shifts by an hour', () => {
      // Reviewed 09:00 GMT on Saturday 28 Mar → due 09:00 UTC Sunday = 10:00 BST, still Sunday.
      const reviewed = at('2026-03-28T09:00:00.000Z');
      const due = nextReviewAt(reviewed, 0);
      expect(due.toISOString()).toBe('2026-03-29T09:00:00.000Z');
      const group = groupByLocalDay(
        [{ ...makeCard(), nextReviewAt: toIso(due) }],
        LONDON_SPRING_2026,
      );
      expect(group[0]?.day).toBe('2026-03-29');
    });
  });
});
