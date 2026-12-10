/**
 * Which cards are due, and how to group them by local day for display.
 * A card is due once its due instant falls before the end of the user's local day
 * (docs/adr/0006-due-by-end-of-local-day.md).
 */
import { localDayKey, startOfNextLocalDay, toDate, toMs, type ZoneOffset } from './time';
import type { Card } from './types';

/** Due today: its due instant is before local midnight tonight. */
export function isDue(card: Card, now: Date, zone: ZoneOffset): boolean {
  return toMs(card.nextReviewAt) < startOfNextLocalDay(now, zone).getTime();
}

/** Cards due today, most overdue first; ties broken by id so the order is stable. */
export function dueQueue(cards: readonly Card[], now: Date, zone: ZoneOffset): Card[] {
  const cutoff = startOfNextLocalDay(now, zone).getTime();
  return cards.filter((c) => toMs(c.nextReviewAt) < cutoff).sort(byNextReviewThenId);
}

export interface DayGroup {
  /** Local calendar day, `YYYY-MM-DD`. */
  readonly day: string;
  readonly cards: readonly Card[];
}

/** Cards grouped by the local calendar day of their next review, earliest day first. */
export function groupByLocalDay(cards: readonly Card[], zone: ZoneOffset): DayGroup[] {
  const groups = new Map<string, Card[]>();
  for (const card of [...cards].sort(byNextReviewThenId)) {
    const day = localDayKey(toDate(card.nextReviewAt), zone);
    const group = groups.get(day);
    if (group) group.push(card);
    else groups.set(day, [card]);
  }
  return [...groups].map(([day, grouped]) => ({ day, cards: grouped }));
}

function byNextReviewThenId(a: Card, b: Card): number {
  return toMs(a.nextReviewAt) - toMs(b.nextReviewAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
