# 0008. A hand-written service worker

Date: 2026-12-10

## Status

Accepted

## Context

The app must work with no network after the first load, and be installable. That needs a web app
manifest and a service worker that caches the built files. The brief allows `vite-plugin-pwa`,
which wraps Workbox. That is a large toolchain for an app whose entire output is one HTML file,
one JS bundle, one CSS file, a few self-hosted font files and an icon.

## Decision

**Write the service worker by hand, at about 60 lines, plus a 25-line Vite plugin in
`vite.config.ts`.**

- At build time the plugin lists every emitted file and writes `sw.js`. The file carries that
  list, and a cache name derived from a hash of the list.
- On `install` the worker caches every listed file. On `activate` it deletes caches from earlier
  builds and takes control.
- On `fetch`, for same-origin GET requests only, it answers from the cache first and falls back
  to the network. Navigations get the cached `index.html`, because routing is by hash (ADR 0004)
  and there is only one page. Nothing is ever fetched from another origin.
- A new build installs in the background and takes over on the next visit. There is no "update
  available" prompt: with no server data, an old tab and a new tab cannot disagree about anything
  but the code itself.
- The worker is registered only in production builds, so the dev server never serves stale code.

The manifest is a static file in `public/`, with an SVG icon and PNG fallbacks at 192 and
512 pixels.

## Consequences

- No new dependency, and the whole offline story fits on one screen.
- We own the edge cases Workbox would handle. That means cache versioning, which the hash in the
  cache name covers, and partial installs, which are atomic because `cache.addAll` fails as a
  whole.
- If the app ever grows routes that need runtime caching strategies, this decision should be
  revisited.
