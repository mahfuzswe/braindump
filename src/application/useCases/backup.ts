import { makeBackup, parseBackup, planMerge, type Backup } from '../../domain/backup';
import type { CardRepository } from '../ports/CardRepository';
import type { Clock } from '../ports/Clock';
import type { SourceRepository } from '../ports/SourceRepository';
import type { TransactionRunner } from '../ports/TransactionRunner';

export interface BackupDeps {
  readonly cards: CardRepository;
  readonly sources: SourceRepository;
  readonly clock: Clock;
  readonly transaction: TransactionRunner;
}

export function makeExportLibrary(deps: BackupDeps) {
  return async function exportLibrary(): Promise<Backup> {
    const [sources, cards] = await Promise.all([deps.sources.list(), deps.cards.list()]);
    return makeBackup(sources, cards, deps.clock.now());
  };
}

export type ImportResult =
  | {
      ok: true;
      addedSources: number;
      addedCards: number;
      skippedSources: number;
      skippedCards: number;
    }
  | { ok: false; problem: string };

/** Merges a backup into the library (ADR 0007): validate everything, add only what is new. */
export function makeImportLibrary(deps: BackupDeps) {
  return async function importLibrary(file: unknown): Promise<ImportResult> {
    return deps.transaction.run(async () => {
      const [sources, cards] = await Promise.all([deps.sources.list(), deps.cards.list()]);
      const storedSourceIds = new Set(sources.map((s) => s.id));
      const parsed = parseBackup(file, storedSourceIds);
      if (!parsed.ok) return parsed;

      const plan = planMerge(parsed.backup, storedSourceIds, new Set(cards.map((c) => c.id)));
      for (const source of plan.sources) await deps.sources.add(source);
      if (plan.cards.length > 0) await deps.cards.add(plan.cards);
      return {
        ok: true,
        addedSources: plan.sources.length,
        addedCards: plan.cards.length,
        skippedSources: plan.skippedSources,
        skippedCards: plan.skippedCards,
      };
    });
  };
}

export type ExportLibrary = ReturnType<typeof makeExportLibrary>;
export type ImportLibrary = ReturnType<typeof makeImportLibrary>;
