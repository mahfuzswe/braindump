import type { IsoInstant } from './time';

export type { IsoInstant } from './time';

/** An honest self-assessment of recall. */
export type Grade = 'forgot' | 'hazy' | 'got_it';

export type SourceKind = 'book' | 'course' | 'video' | 'article' | 'other';

/** Something read or watched. Only groups cards; it has no schedule of its own. */
export interface Source {
  readonly id: string;
  readonly kind: SourceKind;
  readonly title: string;
  readonly createdAt: IsoInstant;
}

/** One grading event. Append-only: never edited or removed once recorded. */
export interface Review {
  readonly at: IsoInstant;
  readonly grade: Grade;
  readonly stepBefore: number;
  readonly stepAfter: number;
  /** When the card was due at the moment it was reviewed. */
  readonly dueAt: IsoInstant;
  /** Reviewed before the local day it was due (ADR 0006). Early reviews neither climb nor grow. */
  readonly early: boolean;
}

/** The unit of review. Carries its own schedule. */
export interface Card {
  readonly id: string;
  readonly sourceId: string;
  /** The question, shown alone. */
  readonly cue: string;
  /** The answer, in the user's own words. Hidden until revealed. */
  readonly recall: string;
  readonly createdAt: IsoInstant;
  /** Index into LADDER_DAYS. */
  readonly step: number;
  readonly nextReviewAt: IsoInstant;
  readonly history: readonly Review[];
}
