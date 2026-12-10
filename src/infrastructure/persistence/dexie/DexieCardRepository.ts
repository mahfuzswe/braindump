import type { CardRepository } from '../../../application/ports/CardRepository';
import type { Card } from '../../../domain/types';
import type { EbbDatabase } from './db';

export class DexieCardRepository implements CardRepository {
  constructor(private readonly db: EbbDatabase) {}

  get(id: string): Promise<Card | undefined> {
    return this.db.cards.get(id);
  }

  list(): Promise<Card[]> {
    return this.db.cards.toArray();
  }

  async add(cards: readonly Card[]): Promise<void> {
    await this.db.cards.bulkAdd([...cards]);
  }

  /** Refuses to shorten or rewrite history: the guard runs inside the write transaction. */
  async update(card: Card): Promise<void> {
    await this.db.transaction('rw', this.db.cards, async () => {
      const existing = await this.db.cards.get(card.id);
      if (!existing) throw new Error(`No card ${card.id}`);
      const prefix = card.history.slice(0, existing.history.length);
      if (JSON.stringify(prefix) !== JSON.stringify(existing.history)) {
        throw new Error('History is append-only');
      }
      await this.db.cards.put(card);
    });
  }
}
