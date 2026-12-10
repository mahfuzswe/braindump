import type { IdGenerator } from '../../application/ports/IdGenerator';

const MAX_COUNTER = 0xfff;
const hex = (n: number, width: number): string => n.toString(16).padStart(width, '0');

/**
 * UUIDv7-shaped ids that sort lexicographically in generation order:
 * 48-bit millisecond timestamp, then a 12-bit counter for ids made in the same millisecond,
 * then random bits. Monotonic even if the wall clock steps backwards.
 */
export class TimeOrderedIdGenerator implements IdGenerator {
  private lastMs = -1;
  private counter = 0;

  constructor(private readonly nowMs: () => number = () => Date.now()) {}

  newId(): string {
    const ms = this.nowMs();
    if (ms > this.lastMs) {
      this.lastMs = ms;
      this.counter = 0;
    } else if (this.counter < MAX_COUNTER) {
      this.counter += 1;
    } else {
      this.lastMs += 1; // counter exhausted: borrow the next millisecond
      this.counter = 0;
    }

    const time = hex(this.lastMs, 12);
    const random = crypto.getRandomValues(new Uint8Array(8));
    const r = Array.from(random, (b) => hex(b, 2)).join('');
    const variant = hex(8 + ((random[0] ?? 0) & 0x3), 1);
    return `${time.slice(0, 8)}-${time.slice(8)}-7${hex(this.counter, 3)}-${variant}${r.slice(1, 4)}-${r.slice(4, 16)}`;
  }
}
