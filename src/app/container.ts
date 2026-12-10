/**
 * The composition root: the one place adapters meet use cases (ADR 0003).
 */
import { makeExportLibrary, makeImportLibrary } from '../application/useCases/backup';
import { makeCaptureSource } from '../application/useCases/captureSource';
import { makeGetDueQueue } from '../application/useCases/getDueQueue';
import { makeGetLibrary } from '../application/useCases/getLibrary';
import { makeGetRetentionSeries } from '../application/useCases/getRetentionSeries';
import { makeGradeCard } from '../application/useCases/gradeCard';
import { SystemClock } from '../infrastructure/clock/SystemClock';
import { TimeOrderedIdGenerator } from '../infrastructure/ids/TimeOrderedIdGenerator';
import { EbbDatabase } from '../infrastructure/persistence/dexie/db';
import { DexieCardRepository } from '../infrastructure/persistence/dexie/DexieCardRepository';
import { DexieSourceRepository } from '../infrastructure/persistence/dexie/DexieSourceRepository';
import { DexieTransactionRunner } from '../infrastructure/persistence/dexie/DexieTransactionRunner';

export function createContainer(db: EbbDatabase = new EbbDatabase()) {
  const deps = {
    sources: new DexieSourceRepository(db),
    cards: new DexieCardRepository(db),
    transaction: new DexieTransactionRunner(db),
    clock: new SystemClock(),
    ids: new TimeOrderedIdGenerator(),
  };
  return {
    captureSource: makeCaptureSource(deps),
    gradeCard: makeGradeCard(deps),
    getDueQueue: makeGetDueQueue(deps),
    getLibrary: makeGetLibrary(deps),
    getRetentionSeries: makeGetRetentionSeries(deps),
    exportLibrary: makeExportLibrary(deps),
    importLibrary: makeImportLibrary(deps),
  };
}

export type Container = ReturnType<typeof createContainer>;
