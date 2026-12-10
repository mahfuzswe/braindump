import type { Card, Source } from '../../domain/types';
import type { CardRepository } from '../ports/CardRepository';
import type { SourceRepository } from '../ports/SourceRepository';

export interface LibraryEntry {
  readonly source: Source;
  /** In the order they were written. */
  readonly cards: readonly Card[];
}

export interface GetLibraryDeps {
  readonly sources: SourceRepository;
  readonly cards: CardRepository;
}

/** Every source, newest first, each with its cards. */
export function makeGetLibrary(deps: GetLibraryDeps) {
  return async function getLibrary(): Promise<LibraryEntry[]> {
    const [sources, cards] = await Promise.all([deps.sources.list(), deps.cards.list()]);
    const bySource = new Map<string, Card[]>();
    for (const card of [...cards].sort(byCreatedThenId)) {
      const list = bySource.get(card.sourceId);
      if (list) list.push(card);
      else bySource.set(card.sourceId, [card]);
    }
    return [...sources]
      .sort((a, b) => -byCreatedThenId(a, b))
      .map((source) => ({ source, cards: bySource.get(source.id) ?? [] }));
  };
}

function byCreatedThenId(a: Source | Card, b: Source | Card): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export type GetLibrary = ReturnType<typeof makeGetLibrary>;
