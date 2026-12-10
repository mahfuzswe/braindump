# BrainDump

A spaced-recall app for things you read and watch.

You capture what you learned as a question and an answer, in your own words. BrainDump asks you the
question again after 1 day, then 3, 7, 14 and 30. Each time, you try to recall the answer before
revealing it, and grade yourself honestly: _Forgot_, _Hazy_ or _Got it_. Over a few weeks the
forgetting curve flattens.

It runs entirely in your browser. There is no account, no server and no network traffic after the
first load. Your cards never leave the device.

## Why it exists

Most of what we read is gone within days. Rereading feels like learning, but recognising a page is
not the same as recalling it. What works is retrieval at widening intervals: close the book, ask
yourself what you remember, and come back just as you are starting to forget.

BrainDump is that loop and nothing else. Writing the answer yourself is the point, so it will never
write cards for you.

## How it works

- **Capture.** A _source_ (a book, course, video or article) holds one or more _cards_. A card is a
  cue and a recall. A recall must be at least three words of your own.
- **Today.** Cards due by the end of your local day are waiting. A card reviewed at 9 pm comes back
  the next morning, not at 9 pm.
- **Review.** You see the cue alone. Recall it, aloud or in the optional box, then reveal. Each
  grade button says what it will do before you press it.
  - _Got it_ moves the card up the ladder.
  - _Hazy_ keeps it on the same rung.
  - _Forgot_ sends it back to 1 day.
  - A card that reaches 30 days with _Got it_ is **kept**.
  - Reviewing early is allowed, but doesn't count as progress.
- **Curve.** An estimate of how much you would still recall across all your cards, from a simple
  model (`R = e^(−t/S)`, where each on-time review increases the stability `S`). It is labelled as
  a model throughout, because it is one: BrainDump never tests you, so it cannot measure your memory.
  There is a one-sentence summary and a data table for anyone who can't see the chart.

Keyboard: `Space` reveals, `1` `2` `3` grade, `Esc` leaves. The shortcuts are shown on screen.

## Your data

Everything is stored in IndexedDB in the browser you use. Clearing site data, or moving to another
computer, loses it. **Download a backup from the foot of the Library screen now and then.**
Restoring a backup adds whatever is missing and never overwrites a card you already have, so
restoring twice is harmless ([ADR 0007](docs/adr/0007-json-backup-and-merge-import.md)).

After the first visit the app works offline, and the browser can install it as an app
([ADR 0008](docs/adr/0008-hand-written-service-worker.md)). There are no analytics or telemetry,
and no third-party requests. The fonts are self-hosted.

## Run it

Requires Node 22 or later.

```bash
npm install
npm run dev          # http://localhost:5173
```

| Command            | What it does                                                |
| ------------------ | ----------------------------------------------------------- |
| `npm run dev`      | Vite dev server (no service worker, so nothing goes stale)  |
| `npm run verify`   | typecheck, lint, unit tests with coverage, production build |
| `npm run test`     | Vitest in watch mode                                        |
| `npm run test:e2e` | Playwright against the production build                     |
| `npm run build`    | production build into `dist/`                               |
| `npm run preview`  | serve `dist/` locally                                       |

`npm run verify` is the gate: CI runs it on every push, and a commit is not done until it passes.
Before the first e2e run, install the browser once with `npx playwright install chromium`.

## How it is built

React 19, TypeScript in strict mode, Vite, Tailwind CSS v4 and Dexie (IndexedDB). There is no
component library and no charting library. The handful of primitives and the one chart are
hand-built ([ADR 0005](docs/adr/0005-no-component-library.md)).

The code is hexagonal. Dependencies point inward only, and ESLint enforces it:

```
ui ──▶ application ──▶ domain
            ▲
     infrastructure
```

```
src/
  domain/          pure TypeScript: the ladder, dueness, the retention model, backup validation.
                   No imports, no clock, no I/O. Every function takes `now` as an argument.
  application/     ports (repository, clock, ids, transactions) and use cases
  infrastructure/  the adapters: Dexie repositories and migrations, system clock, id generator
  ui/              screens, primitives and hooks. Calls use cases, never the database
  app/             the composition root: the one place adapters are wired to use cases
build/             the Vite plugin that writes the service worker
e2e/               Playwright specs
docs/adr/          architecture decision records
```

Some rules that hold throughout:

- **Times:** every timestamp is stored as a UTC ISO string and shown in local time.
- **History:** a card's history is append-only. Nothing ever rewrites a past review.
- **Scheduling:** all scheduling logic lives in `domain/schedule.ts`.
- **Schema changes** go through a versioned Dexie migration that cannot lose data.

### Tests

- **Domain and application:** behavioural specs running against in-memory fakes and a frozen
  clock, at 100% line coverage. They cover grading at the first and last rung, late reviews, two
  reviews in a day, daylight-saving days and an empty library.
- **UI:** the capture and review flows, tested with React Testing Library.
- **Playwright, in a real browser:**
  - capture → review → grade → schedule advanced
  - a keyboard-only pass through every screen
  - offline reload and capture
  - a backup round trip into an empty browser

## Decisions

Each decision with real trade-offs is recorded in [`docs/adr/`](docs/adr/):

0. [Record architecture decisions](docs/adr/0000-record-architecture-decisions.md)
1. [The ladder and grading rules](docs/adr/0001-ladder-and-grading-rules.md)
2. [The retention model](docs/adr/0002-retention-model.md)
3. [Local-first persistence](docs/adr/0003-local-first-persistence.md)
4. [Hand-rolled hash routing](docs/adr/0004-hand-rolled-hash-routing.md)
5. [No component library](docs/adr/0005-no-component-library.md)
6. [Due by the end of the local day](docs/adr/0006-due-by-end-of-local-day.md)
7. [JSON backup and merge import](docs/adr/0007-json-backup-and-merge-import.md)
8. [A hand-written service worker](docs/adr/0008-hand-written-service-worker.md)
9. [Rename to BrainDump; stored identifiers keep "ebb"](docs/adr/0009-rename-to-braindump.md)

## Deploying

The build is a static folder with relative paths, so any static host can serve `dist/` from any
path. This repository deploys to GitHub Pages:

1. Push the repository to GitHub.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Every push to `main` then runs the checks, the end-to-end tests and the deploy, in that order.
   The site appears at `https://<user>.github.io/<repo>/`.

## Deliberately left out

These are decisions, not gaps:

- **Accounts and login.** There is one owner. Authentication would be the largest part of the app
  and would serve nobody.
- **Cloud sync.** Worth having one day, but the complexity is real. The repository ports are where
  it would plug in, as a new adapter.
- **AI-written cards or summaries.** Writing the recall yourself is the mechanism. Automating it
  would remove the learning.
- **Tags, folders and nesting.** Sources group cards, and that is enough at this size.
- **Notifications and email digests.** They need a server and a permission prompt. Opening the app
  on Today is the reminder.
- **Imports from Kindle, Notion or Readwise.** Each one is a project. Capturing by hand comes
  first.
- **Streaks, points and badges.** They reward the wrong thing. A streak punishes an honest
  "Forgot".
- **A configurable algorithm.** One good ladder. A setting would only postpone the decision.
