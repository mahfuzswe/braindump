import { describe, expect, it } from 'vitest';
import { asIsoInstant, localDayKey, toDate, toIso, toMs } from '../time';

describe('UTC ISO instants', () => {
  it('formats a Date in canonical UTC form', () => {
    expect(toIso(new Date(Date.UTC(2026, 11, 10, 9, 30)))).toBe('2026-12-10T09:30:00.000Z');
  });

  it('refuses an invalid Date', () => {
    expect(() => toIso(new Date('nope'))).toThrow(RangeError);
  });

  it('round-trips through Date and milliseconds', () => {
    const iso = asIsoInstant('2026-12-10T09:30:00.000Z');
    expect(toIso(toDate(iso))).toBe(iso);
    expect(toMs(iso)).toBe(Date.UTC(2026, 11, 10, 9, 30));
  });

  it.each([
    ['a local time without a zone', '2026-12-10T09:30:00'],
    ['an offset other than Z', '2026-12-10T09:30:00.000+01:00'],
    ['a date only', '2026-12-10'],
    ['no milliseconds', '2026-12-10T09:30:00Z'],
    ['an impossible date', '2026-02-30T09:30:00.000Z'],
    ['garbage', 'yesterday'],
  ])('rejects %s', (_label, value) => {
    expect(() => asIsoInstant(value)).toThrow(RangeError);
  });
});

describe('localDayKey', () => {
  it('shifts by the zone offset at that instant', () => {
    const instant = new Date('2026-12-10T23:30:00.000Z');
    expect(localDayKey(instant, () => 0)).toBe('2026-12-10');
    expect(localDayKey(instant, () => 60)).toBe('2026-12-11');
    expect(localDayKey(instant, () => -600)).toBe('2026-12-10');
  });
});
