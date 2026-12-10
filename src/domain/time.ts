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

const mod = (a: number, b: number): number => ((a % b) + b) % b;

/** The UTC instant at which the local day containing `instant` began. */
export function startOfLocalDay(instant: Date, offset: ZoneOffset): Date {
  const localMs = instant.getTime() + offset(instant) * MINUTE_MS;
  const localMidnight = localMs - mod(localMs, DAY_MS);
  // On a DST day the offset in force at midnight can differ from the one at `instant`.
  const guess = new Date(localMidnight - offset(instant) * MINUTE_MS);
  return new Date(localMidnight - offset(guess) * MINUTE_MS);
}

/** The UTC instant at which the next local day begins (local midnight tonight). */
export function startOfNextLocalDay(instant: Date, offset: ZoneOffset): Date {
  const start = startOfLocalDay(instant, offset);
  // Local days are 23–25 hours long, so 36 hours on always lands inside the next one.
  return startOfLocalDay(new Date(start.getTime() + 36 * 3_600_000), offset);
}
