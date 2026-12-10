# 0001. Review ladder and grading rules

Date: 2026-12-10

## Status

Accepted. Amended by [0006](0006-due-by-end-of-local-day.md): dueness is by the end of the local
day, and "early" means before the local day a card is due.

## Context

Ebb's whole mechanism is the spacing effect: return to material at widening gaps. The source video
proposes a ladder of 24 hours → 3 days → 1 week → 2 weeks → 1 month. The app needs one fixed,
explainable rule for how a self-grade moves a card along that ladder. A configurable algorithm is
explicitly out of scope ("settings are a way of avoiding a decision").

Questions the rules must answer:

1. What does each grade do to a card's position on the ladder?
2. What happens at the top of the ladder?
3. How is the next due time computed — from when the card was due, or from when it was reviewed?
4. What happens if a card is reviewed before it is due (e.g. twice in one day)?
5. What does "N days" mean across a daylight-saving change?

## Decision

**Ladder.** `LADDER_DAYS = [1, 3, 7, 14, 30]`. A new card sits at step 0 and is first due one day
after capture.

**Grades.** Three, named for honest self-assessment rather than performance:

| Grade    | Next step                          |
| -------- | ---------------------------------- |
| `forgot` | 0 — back to the bottom             |
| `hazy`   | unchanged — repeat the same gap    |
| `got_it` | step + 1, capped at the final step |

**Top of the ladder.** A card at the final step graded `got_it` stays there and returns every
30 days. It is labelled **kept** (final step, last grade `got_it`). Nothing graduates out:
returning never stops.

**Next due time is measured from the review, not from the old due date.** A card reviewed five
days late and graded `got_it` is next due one full gap after the moment it was actually reviewed.
Measuring from the old due date would punish lateness by scheduling the next review too soon.

**Early reviews do not climb the ladder.** If a card is graded before its due time, `forgot` and
`hazy` behave as usual, but `got_it` keeps the card at its current step instead of advancing it.
The review is still recorded and the card is rescheduled from that moment. Otherwise a user could
climb the whole ladder in one sitting by reviewing the same card five times — the opposite of
spacing. This is the rule that governs "a card reviewed twice in one day".

**Time is elapsed time.** A gap of N days is exactly `N × 86 400 000` ms added to a UTC instant.
Dueness is the plain comparison `nextReviewAt <= now`. Local time is used only for display and
grouping.

**History is append-only.** Each grade appends a `Review` recording `at`, `grade`, `stepBefore`,
`stepAfter` and `dueAt` (what the card was due at when reviewed). The card's current `step` and
`nextReviewAt` are a cache of the history's consequence. A review dated before the card's latest
event is rejected, so history is always chronological.

All of this lives in `src/domain/schedule.ts` and nowhere else.

## Consequences

- The rules fit in one table and one paragraph; a user can predict exactly when a card will return.
- Recording `dueAt` and both steps on every review means a future algorithm can replay history
  without loss.
- **Known cost of elapsed-time scheduling:** a card reviewed at 21:00 is not due until 21:00 the
  next day, so it will not appear on the morning's Today screen. Across a DST change the due time
  also moves by an hour on the wall clock, and a review late in the evening can cross into the
  following local day. The alternative — due at the start of the local calendar day N days later —
  needs the user's time zone inside the scheduling rule. That is deferred to a decision before
  Phase 4 (it can be handled in the due-queue use case, "due by end of today", without changing
  this ladder).
