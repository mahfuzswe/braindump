import { useRef, type ReactNode } from 'react';
import { buttonClasses } from './primitives/Button';
import { Link } from './primitives/Link';
import type { Route } from './router';

const NAV: ReadonlyArray<readonly [Route, string]> = [
  ['today', 'Today'],
  ['library', 'Library'],
  ['curve', 'Curve'],
];

export function AppShell({
  route,
  notice,
  children,
}: {
  route: Route;
  notice: string | null;
  children: ReactNode;
}) {
  const main = useRef<HTMLElement>(null);

  return (
    <div className="min-h-dvh">
      <button
        type="button"
        onClick={() => main.current?.focus()}
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:rounded-md focus:bg-paper focus:px-3 focus:py-2"
      >
        Skip to content
      </button>

      <header className="border-b border-hairline">
        <div className="mx-auto flex max-w-3xl flex-wrap items-baseline gap-x-8 gap-y-3 px-6 py-5">
          <Link to="today" className="font-serif text-2xl font-medium tracking-tight">
            BrainDump
          </Link>
          <nav aria-label="Main" className="flex-1">
            <ul className="flex gap-5 text-sm">
              {NAV.map(([to, label]) => (
                <li key={to}>
                  <Link
                    to={to}
                    aria-current={route === to ? 'page' : undefined}
                    className="text-ink-muted underline-offset-[6px] hover:text-ink aria-[current=page]:text-ink aria-[current=page]:underline"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <Link
            to="capture"
            aria-current={route === 'capture' ? 'page' : undefined}
            className={buttonClasses.primary}
          >
            Capture
          </Link>
        </div>
      </header>

      <div role="status" aria-live="polite" className="mx-auto max-w-3xl px-6">
        {notice ? (
          <p className="mt-6 border-l-2 border-accent bg-paper-raised px-4 py-3 text-sm">
            {notice}
          </p>
        ) : null}
      </div>

      <main ref={main} tabIndex={-1} className="mx-auto max-w-3xl px-6 py-12 focus:outline-none">
        {children}
      </main>
    </div>
  );
}
