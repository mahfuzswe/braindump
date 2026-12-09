# Ebb

Ebb asks you what you learned, again and again, at widening intervals, until it sticks.

A local-first spaced-recall app for things you read and watch. You capture an idea in your own
words, Ebb asks you again after 1, 3, 7, 14 and 30 days, you grade yourself honestly, and the
forgetting curve flattens. One user, no server, no network at runtime.

> Status: Phase 0 (scaffold). No features yet. See `PROMPT.md` for the build plan.

## Why

Most of what we read is forgotten within a week. Spacing is the fix: return to material in widening
gaps and ask yourself what you remember, rather than rereading.

## Run it

```bash
npm install
npm run dev        # Vite dev server
npm run verify     # typecheck + lint + test + build
```

## Structure

```
src/
  domain/          pure TypeScript: types, scheduling, dueness, retention model
  application/     ports and use cases (depends on domain only)
  infrastructure/  Dexie and system-clock adapters
  ui/              primitives, screens, hooks
  app/             composition root and entry point
```

Layer boundaries are enforced by ESLint `no-restricted-imports`. See `CLAUDE.md`.

## Deliberately left out

Accounts, cloud sync, AI-generated cards, tags and folders, notifications, third-party imports,
streaks and badges, a configurable algorithm. See `PROMPT.md` section 9 for the reasons.
