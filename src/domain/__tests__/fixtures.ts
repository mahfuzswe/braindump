import { scheduleNewCard } from '../schedule';
import { DAY_MS, type ZoneOffset } from '../time';

/** A zone with no offset, for specs where local time does not matter. */
export const UTC: ZoneOffset = () => 0;
import type { Card } from '../types';

/** A frozen instant: Thursday 10 Dec 2026, 09:00 UTC. */
export const T0 = new Date('2026-12-10T09:00:00.000Z');

export const at = (iso: string): Date => new Date(iso);
export const plusDays = (d: Date, days: number): Date => new Date(d.getTime() + days * DAY_MS);
export const plusHours = (d: Date, hours: number): Date =>
  new Date(d.getTime() + hours * 3_600_000);

let seq = 0;
export function makeCard(
  now: Date = T0,
  overrides: Partial<Pick<Card, 'id' | 'sourceId'>> = {},
): Card {
  seq += 1;
  return scheduleNewCard(
    {
      id: overrides.id ?? `card-${String(seq)}`,
      sourceId: overrides.sourceId ?? 'source-1',
      cue: 'What did Ebbinghaus find?',
      recall: 'Most of what you learn fades within a day unless you come back to it.',
    },
    now,
  );
}
