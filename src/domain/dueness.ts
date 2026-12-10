/**
 * Which cards are due, and how to group them by local day for display.
 * Dueness is a plain instant comparison; local time only affects grouping.
 */
import { localDayKey, toDate, toMs, type ZoneOffset } from './time';
import type { Card } from './types';

export function isDue(card: Card, now: Date): boolean {
  return toMs(card.nextReviewAt) <= now.getTime();
}

/** Due cards, most overdue first; ties broken by id so the order is stable. */
export function dueQueue(cards: readonly Card[], now: Date): Card[] {
  return cards.filter((c) => isDue(c, now)).sort(byNextReviewThenId);
}

export interface DayGroup {
  /** Local calendar day, `YYYY-MM-DD`. */
  readonly day: string;
  readonly cards: readonly Card[];
}

/** Cards grouped by the local calendar day of their next review, earliest day first. */
export function groupByLocalDay(cards: readonly Card[], offset: ZoneOffset): DayGroup[] {
  const groups = new Map<string, Card[]>();
  for (const card of [...cards].sort(byNextReviewThenId)) {
    const day = localDayKey(toDate(card.nextReviewAt), offset);
    const group = groups.get(day);
    if (group) group.push(card);
    else groups.set(day, [card]);
  }
  return [...groups].map(([day, grouped]) => ({ day, cards: grouped }));
}

function byNextReviewThenId(a: Card, b: Card): number {
  return toMs(a.nextReviewAt) - toMs(b.nextReviewAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
