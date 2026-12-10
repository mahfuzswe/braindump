# 0004. Hand-rolled hash routing

Date: 2026-12-10

## Status

Accepted

## Context

Ebb has four screens (Today, Review, Library, Curve) plus one flow (Capture). There are no nested
layouts, no loaders, no route-level data fetching and no server. The bundle budget is ~150 KB
gzipped. The app is hosted as a static bundle and must work offline as an installed PWA.

Options considered:

1. **React Router.** Mature, accessible, familiar. Its value is nested routes, loaders, actions and
   data APIs, none of which Ebb uses. Adds a dependency for five flat paths.
2. **Hand-rolled History API router** (`/library`). Clean URLs, but every static host then needs a
   rewrite rule sending unknown paths to `index.html`, and the service worker needs a navigation
   fallback. That is configuration we would rather not carry.
3. **Hand-rolled hash router** (`/#/library`). Works on any static host and offline with no
   configuration. URLs are slightly less pretty; there is no SEO concern for a private app.

## Decision

Option 3. A small `ui/router` module (≈40 lines) parses `location.hash` into a typed `Route`,
subscribes to `hashchange` through `useSyncExternalStore`, and exposes `navigate(route)` and a
`Link` component that renders a real `<a href="#/…">`, so links keep native behaviour (open in new
tab, middle-click, keyboard).

Routes:

| Hash        | Screen                                    |
| ----------- | ----------------------------------------- |
| `#/`        | Today (default; unknown hashes land here) |
| `#/review`  | Review                                    |
| `#/library` | Library                                   |
| `#/curve`   | Curve                                     |
| `#/capture` | Capture flow                              |

On every route change, focus moves to the new screen's `<h1>` so screen-reader and keyboard users
learn that the page changed.

## Consequences

- No routing dependency and no host or service-worker configuration.
- We own focus management on navigation, scroll reset and the `aria-current` state on navigation
  links. These are small and tested, but they are ours to get right.
- If Ebb ever needs nested routes or route data loading, React Router is the replacement; the
  `Route` type and `navigate` function are the only seams to change.
