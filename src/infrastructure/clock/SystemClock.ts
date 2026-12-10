import type { Clock } from '../../application/ports/Clock';

/** The real wall clock and the browser's time zone. */
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }

  readonly zoneOffset = (instant: Date): number => -instant.getTimezoneOffset();
}
