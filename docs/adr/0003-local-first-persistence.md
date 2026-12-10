# 0003. Local-first persistence in IndexedDB via Dexie, behind ports

Date: 2026-12-10

## Status

Accepted. The forward references below are now done: export and import are
[0007](0007-json-backup-and-merge-import.md), and the Dexie adapters are exercised by the
Playwright runs in `e2e/`.

## Context

Ebb has one user. The data is small (hundreds of cards, not millions), private and irreplaceable.
A server would bring accounts, hosting, a network dependency at review time and a privacy surface,
and it would serve nobody. The app must work on a plane.

Sync across devices is real value but out of scope for v1. It must later be an adapter swap, not a
rewrite.

## Decision

- **All data lives in the browser's IndexedDB.** No backend, no network calls at runtime. The app
  ships as a static bundle.
- **Dexie** is the IndexedDB wrapper. Raw IndexedDB is verbose and its transaction rules are easy
  to get wrong; Dexie is small, mature, and gives versioned schemas and transactions.
- **Only `src/infrastructure/` knows Dexie exists.** The application layer defines ports —
  `CardRepository`, `SourceRepository`, `TransactionRunner`, `Clock`, `IdGenerator` — and use
  cases depend on those alone. ESLint forbids `dexie` imports outside infrastructure.
- **One composition root**, `src/app/container.ts`, wires adapters into use cases by plain
  constructor arguments. No DI framework.
- **Schema is versioned from day one.** Each change is a new `db.version(n)` with an `upgrade`
  that transforms existing rows. Earlier versions are never edited or removed. Tables are never
  dropped while they hold user data.
- **Writes that belong together run in one transaction.** Capturing a source with its cards goes
  through `TransactionRunner`, so a failure cannot leave a source with no cards.
- Timestamps are stored as canonical UTC ISO strings. That format sorts lexicographically in time
  order, so an index on `nextReviewAt` is a valid time index.

## Consequences

- Data is lost if the user clears site data or loses the device. Export/import (Phase 6) is the
  mitigation and must be easy to find. Requesting persistent storage
  (`navigator.storage.persist()`) should be considered at the same time.
- Use cases are tested against in-memory fakes with a frozen clock — no browser, no database.
  The Dexie adapters are proved separately (a round-trip check now, the Playwright run later).
- Sync in v2 means new adapters behind the same ports, plus a merge rule for the append-only
  history. The domain and UI should not change.
