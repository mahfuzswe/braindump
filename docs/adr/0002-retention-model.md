# 0002. Retention model for the Curve screen

Date: 2026-12-10

## Status

Accepted. Amended by [0006](0006-due-by-end-of-local-day.md): an early review is read from the
review's recorded `early` flag, not from `at < dueAt`.

## Context

The Curve screen shows the user what their reviewing is buying: retention over time, visibly
flattening with each review. Ebb never tests recall objectively — it has only self-grades — so any
retention figure is an estimate. The brief requires the UI to say so.

The model must be simple enough to explain in a sentence, pure (computable from a card's history
alone), and shaped so that the flattening is visible.

## Decision

Each card's retention is modelled as exponential decay since its last event:

    R(t) = exp(-t / S)

where `t` is the time since the card was captured or last reviewed, and `S` is the card's
**stability** in days.

- At capture, `S = 1` day. One day later the model gives `R ≈ 0.37`, in line with Ebbinghaus's
  roughly 70 % loss within a day.
- Every review snaps `R` back to 1.0 (the answer was just seen) and updates `S`:

| Review                    | New stability  |
| ------------------------- | -------------- |
| `forgot`                  | reset to 1 day |
| `hazy`, on time or late   | `S × 1.3`      |
| `got_it`, on time or late | `S × 2.5`      |
| `hazy`/`got_it`, early    | `S` unchanged  |

Early reviews do not grow stability, matching ADR 0001's rule that early reviews do not climb the
ladder.

- The chart aggregates by averaging `R` across every card that existed at each sampled instant.
  Review events are reported separately so the chart can mark them.

With the ladder, a card answered `got_it` every time has retention at its due moments of roughly
0.37 → 0.30 → 0.33 → 0.41 → 0.46 → 0.74: the decay between returns visibly slows.

The constants are named in `src/domain/retention.ts`. They are not user-configurable.

## Consequences

- The model is a plausible shape, not a fitted one. The UI must label it "estimated, not measured".
- Because it is computed from `history`, the constants can change later and the whole curve will
  be recomputed honestly from the same data.
- Computing a series replays each card's history per sample: `O(cards × samples × reviews)`. With
  500 cards, ~100 samples and ~10 reviews each that is ~500 000 cheap steps — acceptable, and
  easy to optimise if it ever is not.
