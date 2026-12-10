import type { ZoneOffset } from '../../domain/time';
import type { Card, Source } from '../../domain/types';
import type { CardRepository } from '../ports/CardRepository';
import type { Clock } from '../ports/Clock';
import type { IdGenerator } from '../ports/IdGenerator';
import type { SourceRepository } from '../ports/SourceRepository';
import type { TransactionRunner } from '../ports/TransactionRunner';

/** Shared in-memory tables, so the fake transaction can snapshot and roll back both. */
export class InMemoryStore {
  sources = new Map<string, Source>();
  cards = new Map<string, Card>();
}

export class InMemorySourceRepository implements SourceRepository {
  constructor(private readonly store: InMemoryStore) {}

  list(): Promise<Source[]> {
    return Promise.resolve([...this.store.sources.values()].map((s) => structuredClone(s)));
  }

  add(source: Source): Promise<void> {
    if (this.store.sources.has(source.id))
      return Promise.reject(new Error(`Duplicate source ${source.id}`));
    this.store.sources.set(source.id, structuredClone(source));
    return Promise.resolve();
  }
}

export class InMemoryCardRepository implements CardRepository {
  /** Set to make the next `add` fail after writing its first card (to test atomicity). */
  failNextAdd = false;

  constructor(private readonly store: InMemoryStore) {}

  get(id: string): Promise<Card | undefined> {
    const card = this.store.cards.get(id);
    return Promise.resolve(card ? structuredClone(card) : undefined);
  }

  list(): Promise<Card[]> {
    return Promise.resolve([...this.store.cards.values()].map((c) => structuredClone(c)));
  }

  add(cards: readonly Card[]): Promise<void> {
    for (const card of cards) {
      if (this.store.cards.has(card.id))
        return Promise.reject(new Error(`Duplicate card ${card.id}`));
      this.store.cards.set(card.id, structuredClone(card));
      if (this.failNextAdd) {
        this.failNextAdd = false;
        return Promise.reject(new Error('Simulated write failure'));
      }
    }
    return Promise.resolve();
  }

  /** Also enforces the append-only history invariant, so any use case that breaks it fails loudly. */
  update(card: Card): Promise<void> {
    const existing = this.store.cards.get(card.id);
    if (!existing) return Promise.reject(new Error(`No card ${card.id}`));
    const prefix = card.history.slice(0, existing.history.length);
    if (JSON.stringify(prefix) !== JSON.stringify(existing.history)) {
      return Promise.reject(new Error('History is append-only'));
    }
    this.store.cards.set(card.id, structuredClone(card));
    return Promise.resolve();
  }
}

export class InMemoryTransactionRunner implements TransactionRunner {
  constructor(private readonly store: InMemoryStore) {}

  async run<T>(work: () => Promise<T>): Promise<T> {
    const sources = new Map(this.store.sources);
    const cards = new Map(this.store.cards);
    try {
      return await work();
    } catch (error) {
      this.store.sources = sources;
      this.store.cards = cards;
      throw error;
    }
  }
}

export class FrozenClock implements Clock {
  constructor(
    private current: Date,
    readonly zoneOffset: ZoneOffset = () => 0,
  ) {}

  now(): Date {
    return new Date(this.current);
  }

  set(to: Date): void {
    this.current = new Date(to);
  }

  advanceDays(days: number): void {
    this.current = new Date(this.current.getTime() + days * 86_400_000);
  }
}

export class SequentialIds implements IdGenerator {
  private n = 0;
  /** Change to give a second fake library ids that cannot collide with the first. */
  prefix = 'id-';
  newId(): string {
    this.n += 1;
    return `${this.prefix}${String(this.n).padStart(4, '0')}`; // padded: ids sort in order
  }
}

/** Everything a use case could need, wired to fakes. */
export function makeFakes(now = new Date('2026-12-10T09:00:00.000Z')) {
  const store = new InMemoryStore();
  return {
    store,
    sources: new InMemorySourceRepository(store),
    cards: new InMemoryCardRepository(store),
    transaction: new InMemoryTransactionRunner(store),
    clock: new FrozenClock(now),
    ids: new SequentialIds(),
  };
}
