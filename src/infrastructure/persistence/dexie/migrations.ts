/**
 * Row transforms for schema upgrades. Pure, so each one is unit-tested without a database.
 * Never edit a migration once released: add a new one.
 */

interface ReviewV1 {
  readonly at: string;
  readonly dueAt: string;
  readonly [field: string]: unknown;
}

interface CardV1 {
  history: readonly ReviewV1[];
  readonly [field: string]: unknown;
}

/**
 * v1 → v2 (ADR 0006): every review gains `early`. Reviews stored under v1 were judged by the v1
 * rule — early means before the exact due instant — so that is what is recorded.
 * Idempotent: a review that already has `early` is left alone.
 */
export function addEarlyFlagToReviews(card: CardV1): void {
  card.history = card.history.map((review) =>
    'early' in review
      ? review
      : { ...review, early: Date.parse(review.at) < Date.parse(review.dueAt) },
  );
}
