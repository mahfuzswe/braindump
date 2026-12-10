import { beforeEach, describe, expect, it } from 'vitest';
import type { CaptureDraft } from '../../domain/capture';
import { toIso } from '../../domain/time';
import { CardNotFoundError } from '../errors';
import { makeCaptureSource } from '../useCases/captureSource';
import { makeGetDueQueue } from '../useCases/getDueQueue';
import { makeGetLibrary } from '../useCases/getLibrary';
import {
  makeGetRetentionSeries,
  MAX_DAILY_ROWS,
  MAX_SHARP_EVENTS,
} from '../useCases/getRetentionSeries';
import { makeGradeCard } from '../useCases/gradeCard';
import { makeFakes } from './fakes';

const draft = (title: string, ...cues: string[]): CaptureDraft => ({
  kind: 'book',
  title,
  cards: cues.map((cue) => ({ cue, recall: `My own words about ${cue}` })),
});

let f: ReturnType<typeof makeFakes>;
let capture: ReturnType<typeof makeCaptureSource>;
let grade: ReturnType<typeof makeGradeCard>;
let dueQueue: ReturnType<typeof makeGetDueQueue>;
let library: ReturnType<typeof makeGetLibrary>;
let curve: ReturnType<typeof makeGetRetentionSeries>;

beforeEach(() => {
  f = makeFakes();
  capture = makeCaptureSource(f);
  grade = makeGradeCard(f);
  dueQueue = makeGetDueQueue(f);
  library = makeGetLibrary(f);
  curve = makeGetRetentionSeries(f);
});

async function captureOk(d: CaptureDraft) {
  const result = await capture(d);
  if (!result.ok) throw new Error('expected capture to succeed');
  return result;
}

describe('captureSource', () => {
  it('saves the source and its cards, each due one day from now', async () => {
    const { source, cards } = await captureOk(draft('Make It Stick', 'q1', 'q2'));
    expect(source).toEqual({
      id: 'id-0001',
      kind: 'book',
      title: 'Make It Stick',
      createdAt: '2026-12-10T09:00:00.000Z',
    });
    expect(cards.map((c) => [c.id, c.sourceId, c.step, c.nextReviewAt])).toEqual([
      ['id-0002', 'id-0001', 0, '2026-12-11T09:00:00.000Z'],
      ['id-0003', 'id-0001', 0, '2026-12-11T09:00:00.000Z'],
    ]);
    expect(await f.sources.list()).toEqual([source]);
    expect(await f.cards.list()).toEqual(cards);
  });

  it('stores text trimmed', async () => {
    const { source, cards } = await captureOk({
      kind: 'video',
      title: '  Forgetting curve  ',
      cards: [{ cue: ' Why? ', recall: '  because it fades fast  ' }],
    });
    expect(source.title).toBe('Forgetting curve');
    expect(cards[0]).toMatchObject({ cue: 'Why?', recall: 'because it fades fast' });
  });

  it('refuses an empty recall and writes nothing', async () => {
    const result = await capture({ kind: 'book', title: 'T', cards: [{ cue: 'q', recall: '  ' }] });
    expect(result).toEqual({
      ok: false,
      issues: [{ field: 'recall', index: 0, problem: 'empty' }],
    });
    expect(f.store.sources.size + f.store.cards.size).toBe(0);
  });

  it('refuses a near-empty recall', async () => {
    const result = await capture({
      kind: 'book',
      title: 'T',
      cards: [{ cue: 'q', recall: 'yes' }],
    });
    expect(result.ok).toBe(false);
  });

  it('is atomic: if a card fails to save, the source is not saved either', async () => {
    f.cards.failNextAdd = true;
    await expect(capture(draft('T', 'q1', 'q2'))).rejects.toThrow('Simulated write failure');
    expect(f.store.sources.size).toBe(0);
    expect(f.store.cards.size).toBe(0);
  });
});

describe('gradeCard', () => {
  it('advances the schedule from the moment of grading and appends to history', async () => {
    const { cards } = await captureOk(draft('T', 'q'));
    const id = cards[0]!.id;
    f.clock.advanceDays(1);
    const graded = await grade(id, 'got_it');
    expect(graded.step).toBe(1);
    expect(graded.nextReviewAt).toBe('2026-12-14T09:00:00.000Z');
    expect(await f.cards.get(id)).toEqual(graded);
    expect(graded.history).toHaveLength(1);
  });

  it('keeps every earlier review when grading again', async () => {
    const { cards } = await captureOk(draft('T', 'q'));
    const id = cards[0]!.id;
    f.clock.advanceDays(1);
    await grade(id, 'forgot');
    f.clock.advanceDays(1);
    const graded = await grade(id, 'hazy');
    expect(graded.history.map((r) => r.grade)).toEqual(['forgot', 'hazy']);
  });

  it('throws CardNotFoundError for an unknown card', async () => {
    await expect(grade('nope', 'got_it')).rejects.toBeInstanceOf(CardNotFoundError);
  });
});

describe('getDueQueue', () => {
  it('is empty with no next date for an empty library', async () => {
    expect(await dueQueue()).toEqual({ due: [], nextDueAt: null });
  });

  it('includes each card’s source', async () => {
    const { source } = await captureOk(draft('Make It Stick', 'q'));
    f.clock.advanceDays(1);
    expect((await dueQueue()).due[0]?.source).toEqual(source);
  });

  it('includes cards due later today, in the user’s zone', async () => {
    await captureOk(draft('T', 'q')); // captured 09:00Z, due 09:00Z tomorrow
    f.clock.set(new Date('2026-12-11T06:00:00.000Z')); // the next morning, three hours early
    expect((await dueQueue()).due).toHaveLength(1);
    f.clock.set(new Date('2026-12-10T23:30:00.000Z')); // the night before
    expect((await dueQueue()).due).toHaveLength(0);
  });

  it('grades a card reviewed that morning as on time', async () => {
    const { cards } = await captureOk(draft('T', 'q'));
    f.clock.set(new Date('2026-12-11T06:00:00.000Z'));
    const graded = await grade(cards[0]!.id, 'got_it');
    expect(graded.step).toBe(1);
    expect(graded.history[0]?.early).toBe(false);
  });

  it('is empty straight after capture, and says when cards return', async () => {
    await captureOk(draft('T', 'q'));
    expect(await dueQueue()).toEqual({ due: [], nextDueAt: '2026-12-11T09:00:00.000Z' });
  });

  it('lists cards once due, then drops them when graded', async () => {
    const { cards } = await captureOk(draft('T', 'q1', 'q2'));
    f.clock.advanceDays(1);
    const queue = await dueQueue();
    expect(queue.due.map((d) => d.card.id)).toEqual(cards.map((c) => c.id));
    expect(queue.nextDueAt).toBeNull();

    await grade(cards[0]!.id, 'got_it');
    const after = await dueQueue();
    expect(after.due.map((d) => d.card.id)).toEqual([cards[1]!.id]);
    expect(after.nextDueAt).toBe('2026-12-14T09:00:00.000Z');
  });

  it('puts the most overdue card first', async () => {
    const older = await captureOk(draft('Old', 'old'));
    f.clock.advanceDays(2);
    const newer = await captureOk(draft('New', 'new'));
    f.clock.advanceDays(5);
    expect((await dueQueue()).due.map((d) => d.card.id)).toEqual([
      older.cards[0]!.id,
      newer.cards[0]!.id,
    ]);
  });
});

describe('getLibrary', () => {
  it('is empty for an empty library', async () => {
    expect(await library()).toEqual([]);
  });

  it('groups cards under their source, newest source first, cards in writing order', async () => {
    const a = await captureOk(draft('First', 'a1', 'a2'));
    f.clock.advanceDays(1);
    const b = await captureOk(draft('Second', 'b1'));
    const entries = await library();
    expect(entries.map((e) => [e.source.title, e.cards.map((c) => c.cue)])).toEqual([
      ['Second', ['b1']],
      ['First', ['a1', 'a2']],
    ]);
    expect(entries[1]?.cards).toEqual(a.cards);
    expect(entries[0]?.source).toEqual(b.source);
  });

  it('keeps a dozen cards from one capture in writing order (same instant, ordered by id)', async () => {
    const cues = Array.from({ length: 12 }, (_, i) => `cue ${String(i + 1)}`);
    await captureOk(draft('Many', ...cues));
    expect((await library())[0]?.cards.map((c) => c.cue)).toEqual(cues);
  });

  it('shows a source even if it somehow has no cards', async () => {
    await f.sources.add({
      id: 's',
      kind: 'other',
      title: 'Orphan',
      createdAt: toIso(f.clock.now()),
    });
    expect(await library()).toEqual([
      { source: expect.objectContaining({ id: 's' }) as unknown, cards: [] },
    ]);
  });
});

describe('getRetentionSeries', () => {
  it('is empty, with no summary, for an empty library', async () => {
    expect(await curve()).toEqual({
      now: '2026-12-10T09:00:00.000Z',
      points: [],
      events: [],
      captures: [],
      daily: [],
      summary: null,
    });
  });

  it('lists later captures once each, but not the first', async () => {
    await captureOk(draft('First', 'q'));
    f.clock.advanceDays(2);
    await captureOk(draft('Second', 'a', 'b'));
    f.clock.advanceDays(1);
    await captureOk(draft('Third', 'c'));
    expect((await curve()).captures).toEqual([
      '2026-12-12T09:00:00.000Z',
      '2026-12-13T09:00:00.000Z',
    ]);
  });

  it('runs from the first capture to a week past now (the projection)', async () => {
    await captureOk(draft('T', 'q'));
    f.clock.advanceDays(2);
    const { points, now } = await curve(10);
    expect(now).toBe('2026-12-12T09:00:00.000Z');
    expect(points[0]).toMatchObject({ at: '2026-12-10T09:00:00.000Z', retention: 1 });
    expect(points.at(-1)?.at).toBe('2026-12-19T09:00:00.000Z');
  });

  it('draws each review as a sharp snap, and marks it', async () => {
    const { cards } = await captureOk(draft('T', 'q'));
    f.clock.advanceDays(1);
    await grade(cards[0]!.id, 'got_it');
    f.clock.advanceDays(9);
    const { points, events } = await curve(10);

    const reviewAt = '2026-12-11T09:00:00.000Z';
    const i = points.findIndex((p) => p.at === reviewAt);
    expect(points[i - 1]?.at).toBe('2026-12-11T08:59:59.999Z');
    expect(points[i - 1]?.retention).toBeCloseTo(Math.exp(-1), 3);
    expect(points[i]?.retention).toBe(1);
    expect(events).toEqual([{ at: reviewAt, cardId: cards[0]!.id, grade: 'got_it' }]);
  });

  it('samples captures sharply too, until there are more than MAX_SHARP_EVENTS events', async () => {
    await captureOk(draft('First', 'q'));
    f.clock.set(new Date('2026-12-10T10:00:00.000Z'));
    const cues = (n: number) => Array.from({ length: n }, (_, i) => `q${String(i)}`);

    await captureOk(draft('Second', ...cues(MAX_SHARP_EVENTS - 1)));
    // At the limit: the second capture adds "just before" and "at" to the 10 even samples.
    expect((await curve(10)).points).toHaveLength(12);

    await captureOk(draft('Third', 'one more'));
    // Past the limit: even samples only.
    expect((await curve(10)).points).toHaveLength(10);
  });

  it('summarises: retention now, and the typical card’s half-life growing with reviews', async () => {
    const { cards } = await captureOk(draft('T', 'a', 'b', 'c'));
    const fresh = await curve();
    expect(fresh.summary).toMatchObject({
      cardCount: 3,
      reviewCount: 0,
      retentionNow: 1,
      halfLifeAtCaptureDays: Math.LN2,
      halfLifeNowDays: Math.LN2,
    });

    f.clock.advanceDays(1);
    for (const card of cards) await grade(card.id, 'got_it');
    const after = await curve();
    expect(after.summary?.reviewCount).toBe(3);
    expect(after.summary?.halfLifeNowDays).toBeCloseTo(2.5 * Math.LN2);
  });

  it('gives one table row per local day, measured at its end, and one for today', async () => {
    await captureOk(draft('T', 'q')); // Thu 10 Dec 09:00Z
    f.clock.set(new Date('2026-12-12T15:00:00.000Z'));
    const { daily } = await curve();
    expect(daily.map((d) => [d.day, d.at])).toEqual([
      ['2026-12-10', '2026-12-11T00:00:00.000Z'],
      ['2026-12-11', '2026-12-12T00:00:00.000Z'],
      ['2026-12-12', '2026-12-12T15:00:00.000Z'],
    ]);
    expect(daily[0]?.retention).toBeCloseTo(Math.exp(-15 / 24));
  });

  it('keeps only the most recent MAX_DAILY_ROWS days in the table', async () => {
    await captureOk(draft('T', 'q'));
    f.clock.advanceDays(200);
    const { daily } = await curve();
    expect(daily).toHaveLength(MAX_DAILY_ROWS);
    expect(daily.at(-1)?.at).toBe(f.clock.now().toISOString());
  });
});
