# Build brief — **Ebb**, a spaced-recall app for things you read and watch

> Paste this file's contents into Claude Code as the opening prompt, or run
> `claude` in this folder and say: _"Read PROMPT.md and CLAUDE.md, then start Phase 0."_

---

## 0. Where this comes from

The source idea is a 2:32 video, _"যা পড়েন বা দেখেন, ভুলে যান কেন? কীভাবে মনে রাখবেন?"_
(Unkempt Thoughts, 6 Dec 2026). Its argument, compressed:

1. You finish a book or a course; a week later you can recall almost nothing. That is not a
   personal failing, it is how the brain is built.
2. In 1885 Hermann Ebbinghaus made himself his only subject, memorised nonsense syllables
   (_beck, lat, zof_), and retested himself at intervals. The result is the **forgetting curve**:
   roughly 40% gone within 20 minutes, 70% within a day, three quarters within a week.
   A 2015 replication found much the same.
3. The brain is a sieve, not a warehouse. Information that never comes back is treated as
   unneeded and released.
4. Ebbinghaus also found the fix — the **spacing effect**. Return to material in widening gaps
   and the curve flattens each time.
5. A workable ladder: **24 hours → 3 days → 1 week → 2 weeks → 1 month**.
6. "Review" does _not_ mean rereading notes. It means **closing the book and asking yourself
   what you learned**. The part that is hard to drag out is the part that stays.
7. Ten books revisited three times each beat fifty books read once. The difference between a
   knowledgeable person and a merely well-read one is not how much they read — it is **how many
   times they came back**.

**The app is that loop, and nothing else.** Capture in your own words → be asked again on a
widening schedule → see your own curve flatten.

---

## 1. Product definition

**Name:** Ebb (short for Ebbinghaus; also the ebb of memory). Rename freely — keep it one word.

**One-sentence pitch:** Ebb asks you what you learned, again and again, at widening intervals,
until it sticks.

**Who it is for:** one person — the owner. A reader who finishes things and forgets them.

**The whole product, in four screens:**

| Screen      | Purpose                                                                        |
| ----------- | ------------------------------------------------------------------------------ |
| **Today**   | The due queue. Opens here. Empty state is a feature, not a failure.            |
| **Review**  | One card at a time. Cue shown, answer hidden. Recall, reveal, self-grade.      |
| **Library** | Everything captured, grouped by source, with each card's next return date.     |
| **Curve**   | One chart: estimated retention over time, visibly flattening with each review. |

### The core loop, mechanically

1. **Capture.** Add a source (book / course / video / article / other). Then write **at least one
   card**: a _cue_ (the question) and a _recall_ (the answer, in your own words). The form must
   refuse an empty or near-empty recall — the act of writing it _is_ the encoding step. The
   placeholder nudges: _"In your own words — what is the one idea you want to keep?"_
2. **Return.** Each card schedules itself on the ladder. Today shows what is due.
3. **Recall.** Review shows the cue alone. The user recalls (silently or by typing), then hits
   reveal, then grades honestly: **Forgot / Hazy / Got it**.
4. **Observe.** The Curve screen shows what that effort is buying.

**The review unit is the card, not the source.** A source groups cards; each card carries its own
schedule. This matters — get it right in the data model.

---

## 2. Scheduling algorithm (the heart — build and test this first)

Pure functions. No dates from `Date.now()` inside them; take a `now` argument. No I/O.

```ts
export const LADDER_DAYS = [1, 3, 7, 14, 30] as const; // from the video

export type Grade = 'forgot' | 'hazy' | 'got_it';

/** Returns the next ladder index. */
export function nextStep(step: number, grade: Grade): number {
  switch (grade) {
    case 'forgot':
      return 0; // back to the bottom
    case 'hazy':
      return step; // repeat the same gap
    case 'got_it':
      return Math.min(step + 1, LADDER_DAYS.length - 1);
  }
}

/** Returns the next due instant. */
export function nextReviewAt(now: Date, step: number): Date;
```

Rules:

- A card at the final step that is graded `got_it` stays at the final step and is labelled
  **kept** in the UI. It still returns every 30 days. Nothing graduates out permanently — the
  video's whole point is that returning never stops.
- Store every instant as a UTC ISO string. Render in the user's local zone. Dueness is a plain
  `nextReviewAt <= now` comparison; _grouping for display_ is by local calendar day.
- Keep a full `history: Review[]` on each card. Never overwrite it — the Curve screen and any
  future algorithm change both depend on it.

### The retention model (for the Curve screen only)

Model a single card's retention as `R(t) = exp(-t / S)`, where stability `S` starts around one day
and grows multiplicatively with each successful review. Aggregate across active cards for the
chart. Each review event is a point where the curve snaps back toward 1.0 and thereafter decays
more slowly.

**Label it honestly in the UI** — something like _"estimated, not measured."_ This is a model of
the user's retention, not a measurement of it. Do not dress an estimate up as data.

---

## 3. Stack

Chosen for the smallest thing that is genuinely good. Do not add to it without asking.

- **Vite + React 19 + TypeScript** in `strict` mode (plus `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`). No Next.js — there is no server, so SSR would be weight with no
  payoff.
- **Local-first persistence:** IndexedDB via **Dexie**. No accounts, no backend, no network calls.
  The app works on a plane. Hosting is a static bundle.
- **Tailwind CSS v4** for utilities. **No component library** — not MUI, not Chakra, not a
  wholesale shadcn install. Hand-build the eight or so primitives this app needs. A kit's defaults
  are exactly the templated look we are avoiding.
- **Routing:** React Router, or hand-rolled if four routes do not justify the dependency. Your
  call — justify it in an ADR.
- **Charting:** draw the curve as hand-written SVG. A charting library for one line chart is a bad
  trade. (If you disagree after trying, say so before installing one.)
- **Testing:** Vitest for domain and application layers; React Testing Library for the two flows
  that matter; one Playwright end-to-end run of capture → review → grade.
- **Tooling:** ESLint (flat config, `typescript-eslint` strict), Prettier, `lint-staged` +
  `husky`, GitHub Actions running typecheck → lint → test → build.

Sync across devices is explicitly **out of scope for v1** — but the architecture below must make
it an adapter swap, not a rewrite.

---

## 4. Architecture

Hexagonal / ports-and-adapters. The point is that the scheduling logic can be tested with no
browser, no database, and no React.

```
src/
  domain/                      # pure TypeScript. imports nothing but other domain files.
    types.ts                   # Source, Card, Review, Grade
    schedule.ts                # LADDER_DAYS, nextStep, nextReviewAt
    retention.ts               # R(t) model, aggregation for the curve
    dueness.ts                 # isDue, groupByLocalDay
    __tests__/

  application/                 # use cases. depends on domain + ports. never on Dexie or React.
    ports/
      CardRepository.ts
      SourceRepository.ts
      Clock.ts
    useCases/
      captureSource.ts
      gradeCard.ts
      getDueQueue.ts
      getRetentionSeries.ts
    __tests__/                 # in-memory fake repositories, frozen clock

  infrastructure/              # the only layer that knows about Dexie or the wall clock
    persistence/dexie/
      db.ts                    # schema + versioned migrations
      DexieCardRepository.ts
      DexieSourceRepository.ts
    clock/SystemClock.ts

  ui/
    primitives/                # Button, Field, Card, Dialog, Toggle, Chart, Kbd, Toast
    screens/                   # Today, Review, Library, Curve
    hooks/                     # thin bindings from use cases to React state
    styles/

  app/
    container.ts               # composition root: the one place adapters meet use cases
    main.tsx
```

**Enforce the boundaries, do not just document them.** Add an ESLint `no-restricted-imports` rule
so that `domain/**` cannot import from `application`, `infrastructure`, `ui`, or any npm package,
and `application/**` cannot import from `infrastructure` or `ui`. A boundary that is only a
convention is not a boundary.

Dependency injection by plain constructor arguments and a hand-written composition root. No DI
framework.

---

## 5. Design direction

The subject is reading and memory. The app should feel like good paper and a quiet room — not a
SaaS dashboard.

- **Type:** one serif for display and for the cards' own text (Fraunces, Instrument Serif, or
  Spectral), one sans for interface chrome (Inter or Geist). Tabular figures for all numbers and
  dates. Reading measure capped near 62 characters.
- **Colour:** warm paper ground (around `#FAF8F4`), ink text (around `#1A1917`), and **one**
  accent — a muted terracotta or deep ochre. Dark mode is a near-black warm ground with
  off-white text, not inverted grey. Grades get three restrained tints; red/amber/green at full
  saturation would be a traffic light, which is the wrong register for honest self-assessment.
- **Space:** generous. Let things breathe. Hairline borders and flat surfaces instead of stacked
  shadows and heavy cards.
- **Motion:** 150–250ms, ease-out, and only where it carries meaning — the reveal, the card
  advancing, the curve drawing in. Honour `prefers-reduced-motion` by cutting all of it.
- **The curve is the signature image.** Thin stroke, no gridline clutter, review events marked,
  the flattening legible at a glance. Spend disproportionate care here.
- **Review is keyboard-first.** `Space` reveals; `1` / `2` / `3` grade; `Esc` leaves. Show the
  shortcuts in the UI rather than hiding them in a help page.

---

## 6. Non-functional requirements

- **Accessibility:** WCAG 2.1 AA. Full keyboard reachability, visible focus rings, correct ARIA
  on the reveal and the dialogs, contrast verified in both themes. The chart needs a text
  equivalent — a short sentence stating the trend, plus a data table behind a disclosure.
- **Performance:** initial JS under ~150 KB gzipped. Lighthouse ≥ 95 on Performance, Accessibility,
  and Best Practices. Interactions under 100 ms with 500 cards stored.
- **Offline:** fully functional with no network after first load. Ship a minimal service worker —
  by hand or via `vite-plugin-pwa`. Installable.
- **Durability:** the user's data is irreplaceable and lives only in their browser. Provide JSON
  export and import, and surface it where a person would actually find it. Write the Dexie schema
  with versioned migrations from day one.
- **Privacy:** no analytics, no telemetry, no third-party requests at runtime. Self-host the fonts.

---

## 7. Engineering standards

- **Conventional Commits.** Small, coherent commits — one logical change each.
- **ADRs** in `docs/adr/`, numbered, using the Nygard template. Required for: local-first instead
  of a server; the ladder constants and grading rules; no component library; the retention model;
  the routing decision.
- **Tests:** ≥ 90% line coverage on `domain/` and `application/` — and they are the _interesting_
  tests, so write them as specifications of behaviour, not coverage filler. Include boundary cases:
  grading at step 0 and at the final step, a card reviewed late, a card reviewed twice in one day,
  daylight-saving transitions, an empty library.
- **No `any`.** No non-null assertions outside tests. No `eslint-disable` without a comment giving
  the reason.
- **README** that a stranger can follow: what it is, why it exists, how to run it, how it is
  structured, and what was deliberately left out.

---

## 8. Build order

Work through these in sequence. **Stop at the end of each phase, summarise what changed, and wait
for me before starting the next.** Do not run ahead.

| Phase | Deliverable                                                                                                                                    | Done when                                                                                    |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **0** | Scaffold: Vite + TS strict, Tailwind v4, ESLint with the boundary rules, Prettier, Vitest, husky, GitHub Actions, `docs/adr/`, README skeleton | `npm run verify` (typecheck + lint + test + build) passes on an empty project; CI green      |
| **1** | `domain/` complete with tests. No UI at all                                                                                                    | The whole ladder, grading, dueness, and retention model are tested and green. Coverage ≥ 90% |
| **2** | Ports, use cases, in-memory fakes, Dexie adapters, composition root                                                                            | Use cases tested against fakes; a scratch script proves the Dexie adapter round-trips        |
| **3** | Capture flow — source + cards, with validation that refuses an empty recall                                                                    | I can add a source with cards and see them in Library                                        |
| **4** | Review flow — due queue, cue-only display, reveal, grading, keyboard shortcuts                                                                 | I can work a queue to empty; schedules visibly advance; Playwright e2e passes                |
| **5** | Curve screen with the honest label and its text equivalent                                                                                     | The chart renders real history and visibly flattens                                          |
| **6** | Polish: dark mode, empty and error states, motion, a11y audit, PWA/offline, export/import                                                      | Lighthouse ≥ 95 across the three categories; keyboard-only pass of every flow                |
| **7** | README, all ADRs written, deploy to static hosting                                                                                             | A stranger can clone, run, and understand it                                                 |

---

## 9. Explicitly out of scope

Minimalism here is a design position, not an excuse — so these are refusals, each with a reason.
Do not build them, and do not quietly leave hooks for them.

| Not building                          | Why                                                                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Accounts, login, multi-user           | One owner. Auth would be the largest subsystem in the app and would serve nobody.                                        |
| Cloud sync                            | Real value, real complexity. v2, behind the repository port.                                                             |
| AI-generated cards or summaries       | Would destroy the product. The friction of writing the recall yourself _is_ the mechanism.                               |
| Tags, folders, nested collections     | A source grouping plus search is enough at this size.                                                                    |
| Push notifications, email digests     | Needs a server and a permission dance. The app opening on Today is the reminder.                                         |
| Imports from Kindle, Notion, Readwise | Each is a project. Hand capture first; see whether it is actually the bottleneck.                                        |
| Streaks, points, badges               | Gamifies the wrong thing. Honest grading matters more than an unbroken chain, and a streak punishes the honest "Forgot". |
| A configurable scheduling algorithm   | Ship one good ladder. Settings are a way of avoiding a decision.                                                         |

If you think something here is wrong, argue for it before building it.

---

## 10. How to work with me

- Read `CLAUDE.md` as well — it holds the standing rules for the repository.
- Ask before adding any dependency not named in section 3.
- When a decision has real trade-offs, write the ADR _before_ the code, and show me the ADR.
- If part of this brief is incoherent or wrong once you are in the code, say so. Do not implement
  something you think is a mistake.
- Prefer deleting code to adding configuration.
- Show me screenshots at the end of phases 3, 4, 5, and 6.

Start with Phase 0.
