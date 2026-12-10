/** Display formatting. Stored instants are UTC; everything shown here is in local time. */
import { isDue } from '../domain/dueness';
import { DAY_MS, localDayKey, type IsoInstant, type ZoneOffset } from '../domain/time';
import type { Card } from '../domain/types';

export const browserZone: ZoneOffset = (instant) => -instant.getTimezoneOffset();

const longDate = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const shortDate = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

/** Whole local calendar days from `from` to `to` (0 = same local day). */
export function localDaysBetween(from: Date, to: Date, zone: ZoneOffset = browserZone): number {
  const a = Date.parse(localDayKey(from, zone));
  const b = Date.parse(localDayKey(to, zone));
  return Math.round((b - a) / DAY_MS);
}

export function formatDate(iso: IsoInstant): string {
  return longDate.format(new Date(iso));
}

/** A future instant in words: "later today, 21:00", "tomorrow", "Friday", "Sat 9 Jan". */
export function describeWhen(instant: IsoInstant, now: Date): string {
  const at = new Date(instant);
  const days = localDaysBetween(now, at);
  if (days <= 0) return `later today, ${time.format(at)}`;
  if (days === 1) return 'tomorrow';
  if (days < 7) return weekday.format(at);
  return shortDate.format(at);
}

/** "Due today" or "Returns tomorrow" etc. */
export function describeReturn(card: Card, now: Date): string {
  return isDue(card, now, browserZone)
    ? 'Due today'
    : `Returns ${describeWhen(card.nextReviewAt, now)}`;
}

const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 0 });
const dayMonth = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const dayMonthTime = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

export function formatPercent(fraction: number): string {
  return percent.format(fraction);
}

export function formatDayMonth(ms: number): string {
  return dayMonth.format(new Date(ms));
}

export function formatDayMonthTime(ms: number): string {
  return dayMonthTime.format(new Date(ms));
}

/** A local day key (`YYYY-MM-DD`) as a readable date, without shifting it through UTC. */
export function formatDayKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return longDate.format(new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1));
}

/** A span of days in rough words: "about 17 hours", "about 2 days", "about 3 weeks". */
export function describeDuration(days: number): string {
  const hours = Math.round(days * 24);
  if (hours < 36) return `about ${plural(Math.max(1, hours), 'hour')}`;
  if (days < 14) return `about ${plural(Math.round(days), 'day')}`;
  if (days < 60) return `about ${plural(Math.round(days / 7), 'week')}`;
  return `about ${plural(Math.round(days / 30), 'month')}`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${String(n)} ${n === 1 ? one : many}`;
}
