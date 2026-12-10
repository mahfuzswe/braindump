/**
 * The review ladder and grading rules. See docs/adr/0001-ladder-and-grading-rules.md.
 * All scheduling arithmetic in the app lives in this file.
 */
import { isDue } from './dueness';
import { DAY_MS, toIso, toMs, type IsoInstant, type ZoneOffset } from './time';
import type { Card, Grade, Review } from './types';

export const LADDER_DAYS = [1, 3, 7, 14, 30] as const; // from the video
export const FINAL_STEP = LADDER_DAYS.length - 1;

function assertStep(step: number): void {
  if (!Number.isInteger(step) || step < 0 || step > FINAL_STEP) {
    throw new RangeError(
      `Step must be an integer from 0 to ${String(FINAL_STEP)}, got ${String(step)}`,
    );
  }
}

/** Days until the next review for a card at `step`. */
export function gapDays(step: number): number {
  const days = LADDER_DAYS[step];
  if (days === undefined) {
    assertStep(step); // throws the descriptive RangeError
    throw new RangeError(`No gap for step ${String(step)}`);
  }
  return days;
}

/** Returns the next ladder index. */
export function nextStep(step: number, grade: Grade): number {
  assertStep(step);
  switch (grade) {
    case 'forgot':
      return 0; // back to the bottom
    case 'hazy':
      return step; // repeat the same gap
    case 'got_it':
      return Math.min(step + 1, FINAL_STEP);
  }
}

/** Returns the next due instant: exactly `gapDays(step)` × 24h after `now`. */
export function nextReviewAt(now: Date, step: number): Date {
  return new Date(now.getTime() + gapDays(step) * DAY_MS);
}

export interface NewCard {
  readonly id: string;
  readonly sourceId: string;
  readonly cue: string;
  readonly recall: string;
}

/** A freshly captured card: step 0, first due one gap after capture, empty history. */
export function scheduleNewCard(input: NewCard, now: Date): Card {
  return {
    ...input,
    createdAt: toIso(now),
    step: 0,
    nextReviewAt: toIso(nextReviewAt(now, 0)),
    history: [],
  };
}

/** The instant of the card's most recent event (capture or review). */
export function lastEventAt(card: Card): number {
  const last = card.history.at(-1);
  return toMs(last ? last.at : card.createdAt);
}

/**
 * Grades a card at `now`. Returns a new card with one review appended.
 * A review is early if the card is not yet due in the user's local day (ADR 0006);
 * an early `got_it` does not climb the ladder.
 */
export function applyReview(card: Card, grade: Grade, now: Date, zone: ZoneOffset): Card {
  if (now.getTime() < lastEventAt(card)) {
    throw new RangeError('A review cannot predate the card’s latest event');
  }
  const early = !isDue(card, now, zone);
  const stepAfter = early && grade === 'got_it' ? card.step : nextStep(card.step, grade);
  const review: Review = {
    at: toIso(now),
    grade,
    stepBefore: card.step,
    stepAfter,
    dueAt: card.nextReviewAt,
    early,
  };
  return {
    ...card,
    step: stepAfter,
    nextReviewAt: toIso(nextReviewAt(now, stepAfter)),
    history: [...card.history, review],
  };
}

/** A card at the top of the ladder whose latest grade was `got_it`. It still returns every 30 days. */
export function isKept(card: Card): boolean {
  return card.step === FINAL_STEP && card.history.at(-1)?.grade === 'got_it';
}

export interface GradeOutcome {
  readonly step: number;
  readonly nextReviewAt: IsoInstant;
  readonly kept: boolean;
}

/** What each grade would do to the card right now, so the UI can say so without doing arithmetic. */
export function previewGrades(
  card: Card,
  now: Date,
  zone: ZoneOffset,
): Record<Grade, GradeOutcome> {
  const outcome = (grade: Grade): GradeOutcome => {
    const graded = applyReview(card, grade, now, zone);
    return { step: graded.step, nextReviewAt: graded.nextReviewAt, kept: isKept(graded) };
  };
  return { forgot: outcome('forgot'), hazy: outcome('hazy'), got_it: outcome('got_it') };
}
