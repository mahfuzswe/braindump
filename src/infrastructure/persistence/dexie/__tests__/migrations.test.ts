import { describe, expect, it } from 'vitest';
import { addEarlyFlagToReviews } from '../migrations';

const v1Review = (at: string, dueAt: string) => ({
  at,
  dueAt,
  grade: 'got_it',
  stepBefore: 0,
  stepAfter: 1,
});

describe('v1 → v2: addEarlyFlagToReviews', () => {
  it('marks a review before its exact due instant as early (the v1 rule)', () => {
    const card: { id: string; history: readonly { at: string; dueAt: string; early?: boolean }[] } =
      {
        id: 'c',
        history: [
          v1Review('2026-12-11T09:00:00.000Z', '2026-12-11T09:00:00.000Z'),
          v1Review('2026-12-11T10:00:00.000Z', '2026-12-14T09:00:00.000Z'),
        ],
      };
    addEarlyFlagToReviews(card);
    expect(card.history.map((r) => r.early)).toEqual([false, true]);
  });

  it('keeps every other field of every review, and the card', () => {
    const card = {
      id: 'c',
      cue: 'q',
      history: [v1Review('2026-12-11T09:00:00.000Z', '2026-12-11T09:00:00.000Z')],
    };
    addEarlyFlagToReviews(card);
    expect(card).toEqual({
      id: 'c',
      cue: 'q',
      history: [
        { ...v1Review('2026-12-11T09:00:00.000Z', '2026-12-11T09:00:00.000Z'), early: false },
      ],
    });
  });

  it('leaves a card with no reviews unchanged', () => {
    const card = { id: 'c', history: [] };
    addEarlyFlagToReviews(card);
    expect(card.history).toEqual([]);
  });

  it('is idempotent: an existing flag is never overwritten', () => {
    const card = {
      id: 'c',
      history: [
        { ...v1Review('2026-12-11T07:00:00.000Z', '2026-12-11T09:00:00.000Z'), early: false },
      ],
    };
    addEarlyFlagToReviews(card);
    expect(card.history[0]?.early).toBe(false);
  });
});
