import {
  normaliseCapture,
  validateCapture,
  type CaptureDraft,
  type CaptureIssue,
} from '../../domain/capture';
import { scheduleNewCard } from '../../domain/schedule';
import { toIso } from '../../domain/time';
import type { Card, Source } from '../../domain/types';
import type { CardRepository } from '../ports/CardRepository';
import type { Clock } from '../ports/Clock';
import type { IdGenerator } from '../ports/IdGenerator';
import type { SourceRepository } from '../ports/SourceRepository';
import type { TransactionRunner } from '../ports/TransactionRunner';

export type CaptureResult =
  | { readonly ok: true; readonly source: Source; readonly cards: readonly Card[] }
  | { readonly ok: false; readonly issues: readonly CaptureIssue[] };

export interface CaptureSourceDeps {
  readonly sources: SourceRepository;
  readonly cards: CardRepository;
  readonly transaction: TransactionRunner;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

/** Saves a new source with its cards, all scheduled from now — or reports why it cannot. */
export function makeCaptureSource(deps: CaptureSourceDeps) {
  return async function captureSource(draft: CaptureDraft): Promise<CaptureResult> {
    const issues = validateCapture(draft);
    if (issues.length > 0) return { ok: false, issues };

    const clean = normaliseCapture(draft);
    const now = deps.clock.now();
    const source: Source = {
      id: deps.ids.newId(),
      kind: clean.kind,
      title: clean.title,
      createdAt: toIso(now),
    };
    const cards = clean.cards.map((c) =>
      scheduleNewCard({ id: deps.ids.newId(), sourceId: source.id, ...c }, now),
    );

    await deps.transaction.run(async () => {
      await deps.sources.add(source);
      await deps.cards.add(cards);
    });
    return { ok: true, source, cards };
  };
}

export type CaptureSource = ReturnType<typeof makeCaptureSource>;
