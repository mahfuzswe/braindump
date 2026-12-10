import type { SourceRepository } from '../../../application/ports/SourceRepository';
import type { Source } from '../../../domain/types';
import type { EbbDatabase } from './db';

export class DexieSourceRepository implements SourceRepository {
  constructor(private readonly db: EbbDatabase) {}

  list(): Promise<Source[]> {
    return this.db.sources.toArray();
  }

  async add(source: Source): Promise<void> {
    await this.db.sources.add(source);
  }
}
