/** Hand-rolled hash routing. See docs/adr/0004-hand-rolled-hash-routing.md. */
import { useSyncExternalStore } from 'react';

export type Route = 'today' | 'review' | 'library' | 'curve' | 'capture';

const PATHS: ReadonlyArray<readonly [Route, string]> = [
  ['today', '/'],
  ['review', '/review'],
  ['library', '/library'],
  ['curve', '/curve'],
  ['capture', '/capture'],
];

export function hrefFor(route: Route): string {
  return `#${PATHS.find(([r]) => r === route)?.[1] ?? '/'}`;
}

/** Unknown or empty hashes land on Today. */
export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '') || '/';
  return PATHS.find(([, p]) => p === path)?.[0] ?? 'today';
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
  };
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, () => parseHash(window.location.hash));
}

export function navigate(route: Route): void {
  window.location.hash = hrefFor(route);
}
