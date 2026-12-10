/**
 * The backup file (ADR 0007): what export writes, and the checks an import must pass before
 * anything is written. Pure: callers pass in what is already stored.
 */
import { FINAL_STEP } from './schedule';
import { asIsoInstant, toIso, toMs, type IsoInstant } from './time';
import type { Card, Grade, Review, Source, SourceKind } from './types';

/** The file's marker. Still 'ebb', the app's first name, so older backups keep restoring (ADR 0009). */
export const BACKUP_APP = 'ebb';
export const BACKUP_FORMAT = 1;

export interface Backup {
  readonly app: typeof BACKUP_APP;
  readonly format: typeof BACKUP_FORMAT;
  readonly exportedAt: IsoInstant;
  readonly sources: readonly Source[];
  readonly cards: readonly Card[];
}

export function makeBackup(
  sources: readonly Source[],
  cards: readonly Card[],
  exportedAt: Date,
): Backup {
  return { app: BACKUP_APP, format: BACKUP_FORMAT, exportedAt: toIso(exportedAt), sources, cards };
}

export type ParseResult = { ok: true; backup: Backup } | { ok: false; problem: string };

const KINDS: readonly SourceKind[] = ['book', 'course', 'video', 'article', 'other'];
const GRADES: readonly Grade[] = ['forgot', 'hazy', 'got_it'];

/** Thrown inside the parser only; turned into `{ ok: false }` at the edge. */
class Invalid extends Error {}

type Obj = Record<string, unknown>;

function obj(value: unknown, where: string): Obj {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Invalid(`${where} is not an object.`);
  }
  return value as Obj;
}

function arr(value: unknown, where: string): unknown[] {
  if (!Array.isArray(value)) throw new Invalid(`${where} is not a list.`);
  return value;
}

function text(o: Obj, key: string, where: string): string {
  const value = o[key];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Invalid(`${where} has no ${key}.`);
  }
  return value;
}

function instant(o: Obj, key: string, where: string): IsoInstant {
  const value = o[key];
  try {
    if (typeof value !== 'string') throw new RangeError();
    return asIsoInstant(value);
  } catch {
    throw new Invalid(`${where} has an invalid ${key} time.`);
  }
}

function step(o: Obj, key: string, where: string): number {
  const value = o[key];
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > FINAL_STEP) {
    throw new Invalid(`${where} has an invalid ${key}.`);
  }
  return value;
}

function oneOf<T extends string>(o: Obj, key: string, allowed: readonly T[], where: string): T {
  const value = o[key];
  const match = allowed.find((a) => a === value);
  if (match === undefined) throw new Invalid(`${where} has an unknown ${key}.`);
  return match;
}

function parseSource(value: unknown, i: number): Source {
  const where = `Source ${String(i + 1)}`;
  const o = obj(value, where);
  return {
    id: text(o, 'id', where),
    kind: oneOf(o, 'kind', KINDS, where),
    title: text(o, 'title', where),
    createdAt: instant(o, 'createdAt', where),
  };
}

function parseReview(value: unknown, where: string): Review {
  const o = obj(value, where);
  if (typeof o.early !== 'boolean') throw new Invalid(`${where} has an invalid early flag.`);
  return {
    at: instant(o, 'at', where),
    grade: oneOf(o, 'grade', GRADES, where),
    stepBefore: step(o, 'stepBefore', where),
    stepAfter: step(o, 'stepAfter', where),
    dueAt: instant(o, 'dueAt', where),
    early: o.early,
  };
}

function parseCard(value: unknown, i: number): Card {
  const where = `Card ${String(i + 1)}`;
  const o = obj(value, where);
  const createdAt = instant(o, 'createdAt', where);
  const history = arr(o.history, `${where}'s history`).map((r, j) =>
    parseReview(r, `${where}, review ${String(j + 1)}`),
  );
  let previous = toMs(createdAt);
  for (const review of history) {
    if (toMs(review.at) < previous) throw new Invalid(`${where}'s history is out of order.`);
    previous = toMs(review.at);
  }
  return {
    id: text(o, 'id', where),
    sourceId: text(o, 'sourceId', where),
    cue: text(o, 'cue', where),
    recall: text(o, 'recall', where),
    createdAt,
    step: step(o, 'step', where),
    nextReviewAt: instant(o, 'nextReviewAt', where),
    history,
  };
}

function unique(ids: readonly string[], what: string): void {
  if (new Set(ids).size !== ids.length) throw new Invalid(`The file lists the same ${what} twice.`);
}

/**
 * Validates an untrusted value as a backup, in full. `storedSourceIds` lets a card point at a
 * source that is already in the library rather than in the file.
 */
export function parseBackup(value: unknown, storedSourceIds: ReadonlySet<string>): ParseResult {
  try {
    const o = obj(value, 'The file');
    if (o.app !== BACKUP_APP) throw new Invalid('This is not an BrainDump backup.');
    if (o.format !== BACKUP_FORMAT) {
      throw new Invalid('This backup was made by a newer version of BrainDump.');
    }
    const exportedAt = instant(o, 'exportedAt', 'The file');
    const sources = arr(o.sources, 'The sources').map(parseSource);
    const cards = arr(o.cards, 'The cards').map(parseCard);
    unique(
      sources.map((s) => s.id),
      'source',
    );
    unique(
      cards.map((c) => c.id),
      'card',
    );
    const known = new Set([...storedSourceIds, ...sources.map((s) => s.id)]);
    const orphan = cards.findIndex((c) => !known.has(c.sourceId));
    if (orphan !== -1) throw new Invalid(`Card ${String(orphan + 1)} belongs to no source.`);
    return {
      ok: true,
      backup: { app: BACKUP_APP, format: BACKUP_FORMAT, exportedAt, sources, cards },
    };
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, problem: error.message };
    throw error;
  }
}

export interface MergePlan {
  readonly sources: readonly Source[];
  readonly cards: readonly Card[];
  readonly skippedSources: number;
  readonly skippedCards: number;
}

/** What an import adds: everything whose id is new. Existing records are never touched. */
export function planMerge(
  backup: Backup,
  storedSourceIds: ReadonlySet<string>,
  storedCardIds: ReadonlySet<string>,
): MergePlan {
  const sources = backup.sources.filter((s) => !storedSourceIds.has(s.id));
  const cards = backup.cards.filter((c) => !storedCardIds.has(c.id));
  return {
    sources,
    cards,
    skippedSources: backup.sources.length - sources.length,
    skippedCards: backup.cards.length - cards.length,
  };
}
