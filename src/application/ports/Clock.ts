import type { ZoneOffset } from '../../domain/time';

/** The only way the application learns the time or the user's time zone. */
export interface Clock {
  now(): Date;
  /** Minutes east of UTC at the given instant (changes with DST). */
  readonly zoneOffset: ZoneOffset;
}
