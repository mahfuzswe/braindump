declare const isoInstantBrand: unique symbol;

/**
 * A UTC instant in the exact form `Date.prototype.toISOString` produces,
 * e.g. `2026-12-10T09:30:00.000Z`. Every stored timestamp has this type.
 */
export type IsoInstant = string & { readonly [isoInstantBrand]: true };

export const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

/** Converts a valid Date to its canonical UTC ISO string. */
export function toIso(date: Date): IsoInstant {
  if (Number.isNaN(date.getTime())) throw new RangeError('Invalid date');
  return date.toISOString() as IsoInstant;
}

/** Validates a string as a canonical UTC ISO instant (round-trips through Date exactly). */
export function asIsoInstant(value: string): IsoInstant {
  const ms = Date.parse(value);
  if (Number.isNaN(ms) || new Date(ms).toISOString() !== value) {
    throw new RangeError(`Not a canonical UTC ISO instant: ${value}`);
  }
  return value as IsoInstant;
}

export function toDate(iso: IsoInstant): Date {
  return new Date(iso);
}

export function toMs(iso: IsoInstant): number {
  return Date.parse(iso);
}

/**
 * The offset of local time from UTC, in minutes east, at a given instant
 * (UTC+1 → 60). A function, not a number, because DST changes it.
 * In the browser: `(d) => -d.getTimezoneOffset()`.
 */
export type ZoneOffset = (instant: Date) => number;

/** The local calendar day containing `instant`, as `YYYY-MM-DD`. */
export function localDayKey(instant: Date, offset: ZoneOffset): string {
  const local = new Date(instant.getTime() + offset(instant) * MINUTE_MS);
  return local.toISOString().slice(0, 10);
}
