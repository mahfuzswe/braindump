# 0000. Record architecture decisions

Date: 2026-12-10

## Status

Accepted

## Context

Decisions with real trade-offs should be written down before the code that depends on them, so the
reasoning survives the person who made it.

## Decision

We keep Architecture Decision Records in `docs/adr/`, numbered sequentially, using Michael Nygard's
template: Title, Date, Status, Context, Decision, Consequences. An ADR is written before the code
for any decision with real trade-offs. Superseded ADRs stay in place and are marked as such.

## Consequences

Each decision is a short, dated file. Reversing a decision means writing a new ADR that supersedes
the old one, not editing history.
