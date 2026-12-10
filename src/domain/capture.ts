/**
 * What a capture must contain. Writing the recall in your own words is the encoding step,
 * so an empty or near-empty recall is refused.
 */
import type { SourceKind } from './types';

/** A recall needs at least this many words to count as an idea in your own words. */
export const MIN_RECALL_WORDS = 3;

export interface CardDraft {
  readonly cue: string;
  readonly recall: string;
}

export interface CaptureDraft {
  readonly kind: SourceKind;
  readonly title: string;
  readonly cards: readonly CardDraft[];
}

export type CaptureIssue =
  | { readonly field: 'title'; readonly problem: 'empty' }
  | { readonly field: 'cards'; readonly problem: 'none' }
  | { readonly field: 'cue'; readonly index: number; readonly problem: 'empty' }
  | { readonly field: 'recall'; readonly index: number; readonly problem: 'empty' | 'too_short' };

export function wordCount(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/u).length : 0;
}

/** Every problem with a draft, in field order. An empty list means it can be saved. */
export function validateCapture(draft: CaptureDraft): CaptureIssue[] {
  const issues: CaptureIssue[] = [];
  if (!draft.title.trim()) issues.push({ field: 'title', problem: 'empty' });
  if (draft.cards.length === 0) issues.push({ field: 'cards', problem: 'none' });
  draft.cards.forEach((card, index) => {
    if (!card.cue.trim()) issues.push({ field: 'cue', index, problem: 'empty' });
    const words = wordCount(card.recall);
    if (words === 0) issues.push({ field: 'recall', index, problem: 'empty' });
    else if (words < MIN_RECALL_WORDS)
      issues.push({ field: 'recall', index, problem: 'too_short' });
  });
  return issues;
}

/** The draft with surrounding whitespace removed, as it should be stored. */
export function normaliseCapture(draft: CaptureDraft): CaptureDraft {
  return {
    kind: draft.kind,
    title: draft.title.trim(),
    cards: draft.cards.map((c) => ({ cue: c.cue.trim(), recall: c.recall.trim() })),
  };
}
