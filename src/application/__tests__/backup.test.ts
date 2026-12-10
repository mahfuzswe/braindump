import { beforeEach, describe, expect, it } from 'vitest';
import type { CaptureDraft } from '../../domain/capture';
import { makeExportLibrary, makeImportLibrary } from '../useCases/backup';
import { makeCaptureSource } from '../useCases/captureSource';
import { makeGradeCard } from '../useCases/gradeCard';
import { makeFakes } from './fakes';

const draft = (title: string, ...cues: string[]): CaptureDraft => ({
  kind: 'book',
  title,
  cards: cues.map((cue) => ({ cue, recall: `My own words about ${cue}` })),
});

/** What a download then an upload does to the backup: a JSON round trip. */
const asFile = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

let home: ReturnType<typeof makeFakes>;
let away: ReturnType<typeof makeFakes>;

beforeEach(() => {
  home = makeFakes();
  away = makeFakes();
});

async function seed(f: ReturnType<typeof makeFakes>, d: CaptureDraft) {
  const result = await makeCaptureSource(f)(d);
  if (!result.ok) throw new Error('expected capture to succeed');
  return result;
}

describe('exportLibrary', () => {
  it('writes every source and card, history included, stamped with now', async () => {
    const { cards } = await seed(home, draft('T', 'a', 'b'));
    home.clock.advanceDays(1);
    await makeGradeCard(home)(cards[0]!.id, 'got_it');

    const backup = await makeExportLibrary(home)();
    expect(backup).toMatchObject({ app: 'ebb', format: 1, exportedAt: '2026-12-11T09:00:00.000Z' });
    expect(backup.sources).toHaveLength(1);
    expect(backup.cards).toHaveLength(2);
    expect(backup.cards.find((c) => c.id === cards[0]!.id)?.history).toHaveLength(1);
  });

  it('exports an empty library as an empty, valid backup', async () => {
    const backup = await makeExportLibrary(home)();
    expect(backup.sources).toEqual([]);
    expect(await makeImportLibrary(away)(asFile(backup))).toEqual({
      ok: true,
      addedSources: 0,
      addedCards: 0,
      skippedSources: 0,
      skippedCards: 0,
    });
  });
});

describe('importLibrary', () => {
  it('restores a backup into an empty library exactly', async () => {
    await seed(home, draft('T', 'a', 'b'));
    const backup = await makeExportLibrary(home)();

    const result = await makeImportLibrary(away)(asFile(backup));
    expect(result).toMatchObject({ ok: true, addedSources: 1, addedCards: 2 });
    expect(await away.sources.list()).toEqual(await home.sources.list());
    expect(await away.cards.list()).toEqual(await home.cards.list());
  });

  it('is harmless to run twice: the second import adds nothing', async () => {
    await seed(home, draft('T', 'a'));
    const file = asFile(await makeExportLibrary(home)());
    await makeImportLibrary(away)(file);
    expect(await makeImportLibrary(away)(file)).toEqual({
      ok: true,
      addedSources: 0,
      addedCards: 0,
      skippedSources: 1,
      skippedCards: 1,
    });
    expect(await away.cards.list()).toHaveLength(1);
  });

  it('never overwrites a stored card, even when the backup’s copy differs', async () => {
    const { cards } = await seed(home, draft('T', 'a'));
    const oldBackup = asFile(await makeExportLibrary(home)());
    home.clock.advanceDays(1);
    await makeGradeCard(home)(cards[0]!.id, 'got_it');

    const result = await makeImportLibrary(home)(oldBackup);
    expect(result).toMatchObject({ ok: true, addedCards: 0, skippedCards: 1 });
    expect((await home.cards.get(cards[0]!.id))?.history).toHaveLength(1);
  });

  it('merges a second library in alongside the first', async () => {
    await seed(home, draft('Home', 'a'));
    away.clock.set(new Date('2026-12-10T10:00:00.000Z'));
    // Distinct ids, as UUIDv7 ids from two browsers would be.
    away.ids.prefix = 'away-';
    await seed(away, draft('Away', 'b', 'c'));

    const result = await makeImportLibrary(home)(asFile(await makeExportLibrary(away)()));
    expect(result).toMatchObject({ ok: true, addedSources: 1, addedCards: 2 });
    expect((await home.sources.list()).map((s) => s.title).sort()).toEqual(['Away', 'Home']);
    expect(await home.cards.list()).toHaveLength(3);
  });

  it('refuses an invalid file and writes nothing', async () => {
    await seed(home, draft('T', 'a'));
    const backup = asFile(await makeExportLibrary(home)()) as { cards: Array<{ step: number }> };
    backup.cards[0]!.step = 9;

    expect(await makeImportLibrary(away)(backup)).toEqual({
      ok: false,
      problem: 'Card 1 has an invalid step.',
    });
    expect(await away.sources.list()).toEqual([]);
  });

  it('rolls back the sources if adding the cards fails', async () => {
    await seed(home, draft('T', 'a'));
    const file = asFile(await makeExportLibrary(home)());
    away.cards.failNextAdd = true;

    await expect(makeImportLibrary(away)(file)).rejects.toThrow('Simulated write failure');
    expect(await away.sources.list()).toEqual([]);
    expect(await away.cards.list()).toEqual([]);
  });
});
