# CLAUDE.md

Standing rules for this repository. `PROMPT.md` holds the build brief and phase plan; this file
holds the rules that outlive it. Read both.

## What this is

**BrainDump** — a local-first spaced-recall app. You capture what you learned in your own words; it asks
you again on a widening ladder (1 / 3 / 7 / 14 / 30 days); you grade yourself honestly; the
forgetting curve flattens. One user, no server, no network at runtime.

## Commands

```bash
npm run dev         # Vite dev server
npm run verify      # typecheck + lint + test + build — must pass before any commit
npm run test        # Vitest, watch mode
npm run test:e2e    # Playwright
npm run typecheck
npm run lint
```

`npm run verify` is the gate. If it fails, the work is not done.

## Architecture rules

Hexagonal. Four layers, and the dependency arrows only point inward:

```
ui ──▶ application ──▶ domain
            ▲
    infrastructure
```

- `domain/` is pure TypeScript. It imports nothing — no npm packages, no other layer. No
  `Date.now()`, no `Math.random()`, no I/O. Functions take `now` as an argument.
- `application/` defines ports (interfaces) and use cases. It may import `domain`. It must never
  import `infrastructure` or `ui`.
- `infrastructure/` implements the ports — Dexie, the system clock. It is the only layer that
  knows those exist.
- `ui/` renders. It calls use cases through hooks and never touches Dexie directly.
- `app/container.ts` is the single composition root. Adapters are wired into use cases there and
  nowhere else.

These boundaries are enforced by `no-restricted-imports` in the ESLint config. If a rule blocks
you, the design is wrong — fix the design, not the rule.

## Non-negotiables

- TypeScript `strict`. No `any`. No non-null assertions outside tests. Any `eslint-disable` needs
  a comment explaining why.
- Every timestamp is stored as a UTC ISO string and rendered in local time.
- A card's `history` is append-only. Never overwrite or prune it — the Curve screen and any future
  algorithm change both depend on it.
- The review unit is the **card**, not the source. A source only groups cards.
- Scheduling logic lives in `domain/schedule.ts` and nowhere else. No ladder arithmetic in
  components.
- The retention chart is a **model**, and the UI must say so. Never present an estimate as a
  measurement.
- No analytics, no telemetry, no third-party runtime requests. Fonts are self-hosted.
- The user's data exists only in their browser. Anything touching the Dexie schema needs a
  versioned migration and must not be able to lose data.

## Dependencies

The approved set is in `PROMPT.md` section 3. **Ask before adding anything else**, and prefer
writing thirty lines to taking a dependency. Component libraries and charting libraries are
specifically excluded — the primitives and the one chart are hand-built on purpose.

## Testing

- `domain/` and `application/` carry the real tests: ≥ 90% lines, written as specifications of
  behaviour. Use in-memory fake repositories and a frozen clock — never the real database or the
  real clock.
- `ui/` gets tests for the capture flow and the review flow only.
- One Playwright run: capture → review → grade → schedule advanced.
- Cases that must be covered: grading at step 0, grading at the final step, a card reviewed late,
  a card reviewed twice in a day, a DST transition, an empty library.

## Conventions

- Conventional Commits. One logical change per commit.
- ADRs in `docs/adr/`, numbered, Nygard template. Write the ADR before the code for any decision
  with real trade-offs.
- Named exports. No default exports except React route components.
- Filenames: `PascalCase` for components, `camelCase` for everything else.

## Working style

- Stop at the end of each phase in `PROMPT.md`, summarise, and wait. Do not run ahead.
- Say so if something in the brief looks wrong once you are in the code. Do not build something
  you think is a mistake.
- Prefer deleting code to adding configuration.
- Scope creep is the main risk to this project. The out-of-scope list in `PROMPT.md` section 9 is
  a set of refusals, not a backlog.
