// Smoke test: proves the Vitest pipeline runs. Replaced by real specs in Phase 1.
import { describe, expect, it } from 'vitest';

describe('toolchain', () => {
  it('runs tests', () => {
    expect(1 + 1).toBe(2);
  });
});
