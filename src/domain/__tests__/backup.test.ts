import { describe, expect, it } from 'vitest';
import { BACKUP_FORMAT, makeBackup, parseBackup, planMerge, type Backup } from '../backup';
import { applyReview } from '../schedule';
import { toIso } from '../time';
import type { Source } from '../types';
import { makeCard, plusDays, T0, UTC } from './fixtures';

const source: Source = {
  id: 'source-1',
  kind: 'book',
  title: 'Make It Stick',
  createdAt: toIso(T0),
};
const reviewed = applyReview(makeCard(T0, { id: 'c1' }), 'got_it', plusDays(T0, 1), UTC);
const fresh = makeCard(T0, { id: 'c2' });
const none = new Set<string>();

/** A valid backup, round-tripped through JSON as a real file would be. */
function file(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const backup = makeBackup([source], [reviewed, fresh], plusDays(T0, 2));
  return { ...(JSON.parse(JSON.stringify(backup)) as Record<string, unknown>), ...overrides };
}

function problem(value: unknown, stored: ReadonlySet<string> = none): string {
  const result = parseBackup(value, stored);
  if (result.ok) throw new Error('expected the file to be refused');
  return result.problem;
}

/** The file with one field of the first card changed. */
function withCard(patch: Record<string, unknown>) {
  const f = file();
  const cards = f.cards as Array<Record<string, unknown>>;
  return { ...f, cards: [{ ...cards[0], ...patch }, ...cards.slice(1)] };
}

describe('makeBackup', () => {
  it('labels the file, versions it, and stamps the export time', () => {
    const backup = makeBackup([source], [fresh], T0);
    expect(backup).toMatchObject({ app: 'ebb', format: BACKUP_FORMAT, exportedAt: toIso(T0) });
    expect(backup.cards).toEqual([fresh]);
  });
});

describe('parseBackup', () => {
  it('accepts its own export, unchanged — including the full review history', () => {
    const result = parseBackup(file(), none);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.backup.sources).toEqual([source]);
    expect(result.backup.cards).toEqual([reviewed, fresh]);
    expect(result.backup.cards[0]?.history).toHaveLength(1);
  });

  it('accepts an empty library', () => {
    expect(parseBackup(file({ sources: [], cards: [] }), none).ok).toBe(true);
  });

  it('refuses files that are not BrainDump backups', () => {
    expect(problem(null)).toBe('The file is not an object.');
    expect(problem([])).toBe('The file is not an object.');
    expect(problem({ app: 'anki' })).toBe('This is not an BrainDump backup.');
  });

  it('refuses a newer format rather than guessing at it', () => {
    expect(problem(file({ format: 2 }))).toBe(
      'This backup was made by a newer version of BrainDump.',
    );
  });

  it('refuses missing lists and malformed sources', () => {
    expect(problem(file({ cards: 'x' }))).toBe('The cards is not a list.');
    expect(problem(file({ sources: [{ ...source, kind: 'podcast' }] }))).toBe(
      'Source 1 has an unknown kind.',
    );
    expect(problem(file({ sources: [{ ...source, title: '  ' }] }))).toBe('Source 1 has no title.');
  });

  it('refuses times that are not canonical UTC instants', () => {
    expect(problem(file({ exportedAt: '2026-12-10' }))).toBe(
      'The file has an invalid exportedAt time.',
    );
    expect(problem(withCard({ nextReviewAt: 42 }))).toBe(
      'Card 1 has an invalid nextReviewAt time.',
    );
  });

  it('refuses steps off the ladder', () => {
    expect(problem(withCard({ step: 5 }))).toBe('Card 1 has an invalid step.');
    expect(problem(withCard({ step: 1.5 }))).toBe('Card 1 has an invalid step.');
  });

  it('refuses a malformed review, naming it', () => {
    const [review] = reviewed.history;
    expect(problem(withCard({ history: [{ ...review, grade: 'easy' }] }))).toBe(
      'Card 1, review 1 has an unknown grade.',
    );
    expect(problem(withCard({ history: [{ ...review, early: 'no' }] }))).toBe(
      'Card 1, review 1 has an invalid early flag.',
    );
    expect(problem(withCard({ history: 'none' }))).toBe("Card 1's history is not a list.");
  });

  it('refuses a history that runs backwards in time', () => {
    const [review] = reviewed.history;
    const earlier = { ...review, at: toIso(plusDays(T0, -1)) };
    expect(problem(withCard({ history: [earlier] }))).toBe("Card 1's history is out of order.");
  });

  it('refuses duplicate ids within the file', () => {
    expect(problem(file({ sources: [source, source] }))).toBe(
      'The file lists the same source twice.',
    );
    expect(problem(file({ cards: [fresh, fresh] }))).toBe('The file lists the same card twice.');
  });

  it('refuses a card whose source is neither in the file nor already stored', () => {
    expect(problem(file({ sources: [] }))).toBe('Card 1 belongs to no source.');
    expect(parseBackup(file({ sources: [] }), new Set(['source-1'])).ok).toBe(true);
  });
});

describe('parseBackup, on failures that are not about the file', () => {
  it('does not disguise them as "invalid file": they surface as errors', () => {
    const hostile = {
      get app(): string {
        throw new Error('boom');
      },
    };
    expect(() => parseBackup(hostile, none)).toThrow('boom');
  });
});

describe('planMerge', () => {
  const backup: Backup = makeBackup([source], [reviewed, fresh], T0);

  it('adds everything into an empty library', () => {
    expect(planMerge(backup, none, none)).toEqual({
      sources: [source],
      cards: [reviewed, fresh],
      skippedSources: 0,
      skippedCards: 0,
    });
  });

  it('skips anything whose id is already stored, so history is never overwritten', () => {
    const plan = planMerge(backup, new Set(['source-1']), new Set(['c1']));
    expect(plan).toEqual({ sources: [], cards: [fresh], skippedSources: 1, skippedCards: 1 });
  });
});
