import { describe, expect, it } from 'vitest';
import {
  asIsoInstant,
  localDayKey,
  startOfLocalDay,
  startOfNextLocalDay,
  toDate,
  toIso,
  toMs,
  type ZoneOffset,
} from '../time';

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

describe('startOfLocalDay / startOfNextLocalDay', () => {
  const london: ZoneOffset = (d) =>
    d.getTime() >= Date.parse('2026-03-29T01:00:00.000Z') &&
    d.getTime() < Date.parse('2026-10-25T01:00:00.000Z')
      ? 60
      : 0;
  const iso = (d: Date) => d.toISOString();

  it('is UTC midnight in UTC', () => {
    const t = new Date('2026-12-10T15:30:00.000Z');
    expect(iso(startOfLocalDay(t, () => 0))).toBe('2026-12-10T00:00:00.000Z');
    expect(iso(startOfNextLocalDay(t, () => 0))).toBe('2026-12-11T00:00:00.000Z');
  });

  it('shifts to local midnight east and west of UTC', () => {
    const t = new Date('2026-12-10T02:00:00.000Z'); // 21:00 on the 9th in New York, 08:00 on the 10th in Dhaka
    expect(iso(startOfLocalDay(t, () => -300))).toBe('2026-12-09T05:00:00.000Z');
    expect(iso(startOfNextLocalDay(t, () => -300))).toBe('2026-12-10T05:00:00.000Z');
    expect(iso(startOfLocalDay(t, () => 360))).toBe('2026-12-09T18:00:00.000Z');
    expect(iso(startOfNextLocalDay(t, () => 360))).toBe('2026-12-10T18:00:00.000Z');
  });

  it('handles the 23-hour day when clocks go forward', () => {
    const t = new Date('2026-03-29T12:00:00.000Z');
    expect(iso(startOfLocalDay(t, london))).toBe('2026-03-29T00:00:00.000Z');
    expect(iso(startOfNextLocalDay(t, london))).toBe('2026-03-29T23:00:00.000Z');
  });

  it('handles the 25-hour day when clocks go back', () => {
    const t = new Date('2026-10-25T12:00:00.000Z');
    expect(iso(startOfLocalDay(t, london))).toBe('2026-10-24T23:00:00.000Z');
    expect(iso(startOfNextLocalDay(t, london))).toBe('2026-10-26T00:00:00.000Z');
  });

  it('treats local midnight itself as the start of its day', () => {
    const midnight = new Date('2026-12-09T18:00:00.000Z'); // 00:00 on the 10th in UTC+6
    expect(iso(startOfLocalDay(midnight, () => 360))).toBe(iso(midnight));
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
