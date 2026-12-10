import { describe, expect, it } from 'vitest';
import {
  applyReview,
  FINAL_STEP,
  gapDays,
  isKept,
  LADDER_DAYS,
  nextReviewAt,
  nextStep,
  previewGrades,
  scheduleNewCard,
} from '../schedule';
import { toIso } from '../time';
import type { Card, Grade } from '../types';
import { at, makeCard, plusDays, plusHours, T0, UTC } from './fixtures';

/** Grades a card exactly when it falls due, `n` times. */
function gradeOnTime(card: Card, grade: Grade, n = 1): Card {
  let c = card;
  for (let i = 0; i < n; i++) c = applyReview(c, grade, new Date(c.nextReviewAt), UTC);
  return c;
}

describe('the ladder', () => {
  it('is 1, 3, 7, 14 and 30 days, as in the video', () => {
    expect(LADDER_DAYS).toEqual([1, 3, 7, 14, 30]);
    expect(FINAL_STEP).toBe(4);
  });

  it('gives the gap for each step', () => {
    expect(LADDER_DAYS.map((_, step) => gapDays(step))).toEqual([1, 3, 7, 14, 30]);
  });

  it.each([-1, 5, 1.5, Number.NaN])('rejects step %s', (step) => {
    expect(() => gapDays(step)).toThrow(RangeError);
    expect(() => nextStep(step, 'got_it')).toThrow(RangeError);
  });
});

describe('nextStep', () => {
  describe('at step 0', () => {
    it('forgot stays at the bottom', () => {
      expect(nextStep(0, 'forgot')).toBe(0);
    });
    it('hazy repeats the one-day gap', () => {
      expect(nextStep(0, 'hazy')).toBe(0);
    });
    it('got it climbs to step 1', () => {
      expect(nextStep(0, 'got_it')).toBe(1);
    });
  });

  describe('in the middle', () => {
    it('forgot drops back to the bottom', () => {
      expect(nextStep(2, 'forgot')).toBe(0);
    });
    it('hazy repeats the same gap', () => {
      expect(nextStep(2, 'hazy')).toBe(2);
    });
    it('got it climbs one step', () => {
      expect(nextStep(2, 'got_it')).toBe(3);
    });
  });

  describe('at the final step', () => {
    it('got it stays at the final step', () => {
      expect(nextStep(FINAL_STEP, 'got_it')).toBe(FINAL_STEP);
    });
    it('hazy stays at the final step', () => {
      expect(nextStep(FINAL_STEP, 'hazy')).toBe(FINAL_STEP);
    });
    it('forgot still drops to the bottom', () => {
      expect(nextStep(FINAL_STEP, 'forgot')).toBe(0);
    });
  });
});

describe('nextReviewAt', () => {
  it('adds the step’s gap in whole 24-hour days', () => {
    expect(nextReviewAt(T0, 0)).toEqual(plusDays(T0, 1));
    expect(nextReviewAt(T0, 2)).toEqual(plusDays(T0, 7));
    expect(nextReviewAt(T0, FINAL_STEP)).toEqual(plusDays(T0, 30));
  });

  it('does not mutate `now`', () => {
    const now = new Date(T0);
    nextReviewAt(now, 3);
    expect(now).toEqual(T0);
  });

  it('is elapsed time, unaffected by a daylight-saving change', () => {
    // Europe moves clocks forward at 01:00 UTC on 29 Mar 2026. A day is still 24 hours.
    const before = at('2026-03-28T08:00:00.000Z');
    expect(nextReviewAt(before, 0)).toEqual(at('2026-03-29T08:00:00.000Z'));
  });
});

describe('scheduleNewCard', () => {
  it('starts at step 0, due one day after capture, with no history', () => {
    const card = scheduleNewCard({ id: 'c', sourceId: 's', cue: 'q', recall: 'a' }, T0);
    expect(card).toEqual({
      id: 'c',
      sourceId: 's',
      cue: 'q',
      recall: 'a',
      createdAt: '2026-12-10T09:00:00.000Z',
      step: 0,
      nextReviewAt: '2026-12-11T09:00:00.000Z',
      history: [],
    });
  });
});

describe('applyReview', () => {
  it('climbs the full ladder when every on-time review is got it', () => {
    let card = makeCard();
    const gaps: number[] = [];
    for (let i = 0; i < 6; i++) {
      const reviewedAt = new Date(card.nextReviewAt);
      card = applyReview(card, 'got_it', reviewedAt, UTC);
      gaps.push((Date.parse(card.nextReviewAt) - reviewedAt.getTime()) / 86_400_000);
    }
    expect(gaps).toEqual([3, 7, 14, 30, 30, 30]);
    expect(card.step).toBe(FINAL_STEP);
  });

  it('records a review with the grade, both steps and the due time', () => {
    const card = makeCard();
    const reviewed = applyReview(card, 'got_it', plusDays(T0, 1), UTC);
    expect(reviewed.history).toEqual([
      {
        at: '2026-12-11T09:00:00.000Z',
        grade: 'got_it',
        stepBefore: 0,
        stepAfter: 1,
        dueAt: '2026-12-11T09:00:00.000Z',
        early: false,
      },
    ]);
  });

  it('appends to history and never rewrites earlier reviews', () => {
    const once = gradeOnTime(makeCard(), 'got_it', 2);
    const twice = applyReview(once, 'forgot', new Date(once.nextReviewAt), UTC);
    expect(twice.history).toHaveLength(3);
    expect(twice.history.slice(0, 2)).toEqual(once.history);
  });

  it('returns a new card and leaves the original untouched', () => {
    const card = makeCard();
    const snapshot = structuredClone(card);
    applyReview(card, 'got_it', plusDays(T0, 1), UTC);
    expect(card).toEqual(snapshot);
  });

  describe('grading at step 0', () => {
    const due = plusDays(T0, 1);
    it('forgot: stays at 0, due one day after the review', () => {
      const c = applyReview(makeCard(), 'forgot', due, UTC);
      expect([c.step, c.nextReviewAt]).toEqual([0, toIso(plusDays(due, 1))]);
    });
    it('hazy: stays at 0, due one day after the review', () => {
      const c = applyReview(makeCard(), 'hazy', due, UTC);
      expect([c.step, c.nextReviewAt]).toEqual([0, toIso(plusDays(due, 1))]);
    });
    it('got it: step 1, due three days after the review', () => {
      const c = applyReview(makeCard(), 'got_it', due, UTC);
      expect([c.step, c.nextReviewAt]).toEqual([1, toIso(plusDays(due, 3))]);
    });
  });

  describe('grading at the final step', () => {
    const top = gradeOnTime(makeCard(), 'got_it', 4);
    const due = new Date(top.nextReviewAt);

    it('reaches the final step after four on-time got its', () => {
      expect(top.step).toBe(FINAL_STEP);
    });

    it('got it: stays at the final step, returns in 30 days, and is kept', () => {
      const c = applyReview(top, 'got_it', due, UTC);
      expect([c.step, c.nextReviewAt]).toEqual([FINAL_STEP, toIso(plusDays(due, 30))]);
      expect(isKept(c)).toBe(true);
    });

    it('hazy: stays at the final step but is not kept', () => {
      const c = applyReview(top, 'hazy', due, UTC);
      expect(c.step).toBe(FINAL_STEP);
      expect(isKept(c)).toBe(false);
    });

    it('forgot: back to the bottom, due tomorrow', () => {
      const c = applyReview(top, 'forgot', due, UTC);
      expect([c.step, c.nextReviewAt]).toEqual([0, toIso(plusDays(due, 1))]);
    });
  });

  describe('a card reviewed late', () => {
    it('schedules the next gap from when it was actually reviewed, not when it was due', () => {
      const card = makeCard(); // due T0 + 1d
      const late = plusDays(T0, 6); // five days late
      const c = applyReview(card, 'got_it', late, UTC);
      expect(c.step).toBe(1);
      expect(c.nextReviewAt).toBe(toIso(plusDays(late, 3)));
      expect(c.history[0]?.dueAt).toBe(toIso(plusDays(T0, 1)));
    });

    it('applies the grade normally however late it is', () => {
      const c = applyReview(makeCard(), 'forgot', plusDays(T0, 400), UTC);
      expect(c.step).toBe(0);
    });
  });

  describe('a card reviewed twice in one day', () => {
    it('does not climb the ladder on the second, early got it', () => {
      const due = plusDays(T0, 1);
      const first = applyReview(makeCard(), 'got_it', due, UTC); // step 1, due in 3 days
      const later = plusHours(due, 6);
      const second = applyReview(first, 'got_it', later, UTC);
      expect(second.step).toBe(1);
      expect(second.nextReviewAt).toBe(toIso(plusDays(later, 3)));
      expect(second.history).toHaveLength(2);
    });

    it('still drops to the bottom on an early forgot', () => {
      const due = plusDays(T0, 1);
      const first = applyReview(makeCard(), 'got_it', due, UTC);
      const second = applyReview(first, 'forgot', plusHours(due, 2), UTC);
      expect(second.step).toBe(0);
    });

    it('repeats the gap on an early hazy', () => {
      const first = gradeOnTime(makeCard(), 'got_it', 2); // step 2
      const later = plusHours(new Date(first.history.at(-1)?.at ?? ''), 1);
      const second = applyReview(first, 'hazy', later, UTC);
      expect(second.step).toBe(2);
      expect(second.nextReviewAt).toBe(toIso(plusDays(later, 7)));
    });

    it('treats a review at exactly the due instant as on time', () => {
      const c = applyReview(makeCard(), 'got_it', plusDays(T0, 1), UTC);
      expect(c.step).toBe(1);
    });

    it('records the second, same-day review as early', () => {
      const due = plusDays(T0, 1);
      const first = applyReview(makeCard(), 'got_it', due, UTC);
      const second = applyReview(first, 'got_it', plusHours(due, 1), UTC);
      expect(second.history.map((r) => r.early)).toEqual([false, true]);
    });
  });

  describe('a card reviewed on its due day, before its exact due time (ADR 0006)', () => {
    // Due Fri 11 Dec 09:00 UTC; reviewed that morning at 07:00.
    const morning = at('2026-12-11T07:00:00.000Z');

    it('is on time: got it climbs the ladder', () => {
      const c = applyReview(makeCard(), 'got_it', morning, UTC);
      expect(c.step).toBe(1);
      expect(c.history[0]?.early).toBe(false);
    });

    it('schedules the next gap from the moment of review', () => {
      const c = applyReview(makeCard(), 'got_it', morning, UTC);
      expect(c.nextReviewAt).toBe(toIso(plusDays(morning, 3)));
    });

    it('is early the evening before, in the same zone', () => {
      const c = applyReview(makeCard(), 'got_it', at('2026-12-10T23:00:00.000Z'), UTC);
      expect([c.step, c.history[0]?.early]).toEqual([0, true]);
    });

    it('depends on the user’s zone: 23:00Z on the 10th is already the 11th in UTC+2', () => {
      const plusTwo = () => 120;
      const c = applyReview(makeCard(), 'got_it', at('2026-12-10T23:00:00.000Z'), plusTwo);
      expect([c.step, c.history[0]?.early]).toEqual([1, false]);
    });
  });

  it('rejects a review dated before the card’s latest event', () => {
    const card = makeCard();
    expect(() => applyReview(card, 'got_it', plusHours(T0, -1), UTC)).toThrow(RangeError);
    const reviewed = applyReview(card, 'got_it', plusDays(T0, 1), UTC);
    expect(() => applyReview(reviewed, 'got_it', plusDays(T0, 0.5), UTC)).toThrow(RangeError);
  });
});

describe('previewGrades', () => {
  it('says what each grade would do, without changing the card', () => {
    const card = makeCard();
    const now = plusDays(T0, 1);
    expect(previewGrades(card, now, UTC)).toEqual({
      forgot: { step: 0, nextReviewAt: toIso(plusDays(now, 1)), kept: false },
      hazy: { step: 0, nextReviewAt: toIso(plusDays(now, 1)), kept: false },
      got_it: { step: 1, nextReviewAt: toIso(plusDays(now, 3)), kept: false },
    });
    expect(card.history).toEqual([]);
  });

  it('marks got it as keeping a card at the top of the ladder', () => {
    let card = makeCard();
    for (let i = 0; i < 4; i++)
      card = applyReview(card, 'got_it', new Date(card.nextReviewAt), UTC);
    const preview = previewGrades(card, new Date(card.nextReviewAt), UTC);
    expect(preview.got_it).toMatchObject({ step: FINAL_STEP, kept: true });
    expect(preview.hazy.kept).toBe(false);
  });
});

describe('isKept', () => {
  it('is false for a new card', () => {
    expect(isKept(makeCard())).toBe(false);
  });
  it('is false below the final step', () => {
    expect(isKept(gradeOnTime(makeCard(), 'got_it', 3))).toBe(false);
  });
  it('is true once a card reaches the final step on a got it', () => {
    expect(isKept(gradeOnTime(makeCard(), 'got_it', 4))).toBe(true);
  });
});
