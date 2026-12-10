import type { Card } from '../../domain/types';

export interface CardRepository {
  get(id: string): Promise<Card | undefined>;
  list(): Promise<Card[]>;
  /** Inserts new cards. Fails if any id already exists. */
  add(cards: readonly Card[]): Promise<void>;
  /** Replaces an existing card. Its history must only ever have been appended to. */
  update(card: Card): Promise<void>;
}
