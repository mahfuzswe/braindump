# 0006. Cards are due by the end of the local day

Date: 2026-12-10

## Status

Accepted. Amends 0001 (dueness and early reviews) and 0002 (what counts as an early review).

## Context

ADR 0001 made dueness a plain instant comparison, `nextReviewAt <= now`, and flagged the cost: a
card reviewed at 21:00 is not due until 21:00 the next day, so it is missing from the morning's
Today screen. People review in sittings, not at precise instants. A queue that fills up through
the day trickle by trickle works against the habit the app exists to build.

## Decision

**A card is due once its due instant falls before the end of the user's current local day.**

    isDue(card, now, zone) ⇔ nextReviewAt < start of the next local day (in `zone`) after `now`

- Storage is unchanged: `nextReviewAt` is still an exact UTC instant, still `review time + N × 24h`.
  The ladder is unchanged. Only the cut-off moves, from "now" to "local midnight tonight".
- **Early** now means "before the local day the card is due". A card due at 21:00 and reviewed at
  08:00 the same day is on time: `got_it` climbs the ladder and stability grows. Reviewing a card
  again on the day you just graded it is still early (its next due day is at least a day away),
  so the twice-in-a-day rule from 0001 holds.
- Each `Review` records `early: boolean`, decided at review time with the user's zone. The
  retention model reads that flag instead of comparing `at < dueAt`, so the ladder and the model
  can never disagree, and history replay does not need to know the zone the review happened in.
- The zone is passed in (`ZoneOffset`, from the `Clock` port), so the domain stays pure and DST is
  testable.
- Dexie schema v2 backfills `early = at < dueAt` on any review stored under v1 — the rule in force
  when it was recorded.

## Consequences

- Today shows the whole day's work in the morning. A card can be reviewed up to ~24 hours before
  its exact due instant; the spacing loses at most part of a day, which is small against gaps of
  1–30 days.
- `isDue`, `dueQueue` and `applyReview` take a `zone` argument. Every caller must supply the
  user's zone; there is deliberately no default, because a silent UTC default would be wrong for
  almost everyone.
- On a day when clocks change, "end of the local day" is computed with the offset in force at
  local midnight, so the cut-off stays at the real midnight.
