import { describe, expect, it } from 'vitest';
import { TimeOrderedIdGenerator } from '../TimeOrderedIdGenerator';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const sortedCopy = (ids: string[]) => [...ids].sort();

describe('TimeOrderedIdGenerator', () => {
  it('produces UUIDv7-shaped, unique ids', () => {
    const gen = new TimeOrderedIdGenerator();
    const ids = Array.from({ length: 1000 }, () => gen.newId());
    for (const id of ids) expect(id).toMatch(UUID_V7);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('sorts in generation order within the same millisecond', () => {
    const gen = new TimeOrderedIdGenerator(() => 1_765_000_000_000);
    const ids = Array.from({ length: 50 }, () => gen.newId());
    expect(sortedCopy(ids)).toEqual(ids);
  });

  it('sorts in generation order across milliseconds', () => {
    let ms = 1_765_000_000_000;
    const gen = new TimeOrderedIdGenerator(() => (ms += 7));
    const ids = Array.from({ length: 50 }, () => gen.newId());
    expect(sortedCopy(ids)).toEqual(ids);
  });

  it('stays in order when the wall clock steps backwards', () => {
    const times = [2_000, 2_000, 1_000, 1_500, 3_000];
    const gen = new TimeOrderedIdGenerator(() => times.shift() ?? 3_000);
    const ids = Array.from({ length: 5 }, () => gen.newId());
    expect(sortedCopy(ids)).toEqual(ids);
  });

  it('borrows the next millisecond when 4096 ids share one', () => {
    const gen = new TimeOrderedIdGenerator(() => 5_000);
    const ids = Array.from({ length: 5000 }, () => gen.newId());
    expect(sortedCopy(ids)).toEqual(ids);
    expect(new Set(ids).size).toBe(5000);
  });
});
