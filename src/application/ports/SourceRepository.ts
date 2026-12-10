import type { Source } from '../../domain/types';

export interface SourceRepository {
  list(): Promise<Source[]>;
  /** Inserts a new source. Fails if the id already exists. */
  add(source: Source): Promise<void>;
}
