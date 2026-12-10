import type { ReactNode } from 'react';

/**
 * Every screen's <h1>. Focusable (but not tabbable) so the router can move focus to it on
 * navigation, telling keyboard and screen-reader users the page changed.
 */
export function ScreenTitle({ children, lede }: { children: ReactNode; lede?: ReactNode }) {
  return (
    <header className="mb-10">
      <h1
        tabIndex={-1}
        className="font-serif text-4xl font-medium tracking-tight focus:outline-none"
      >
        {children}
      </h1>
      {lede ? <p className="mt-3 max-w-[62ch] text-ink-muted">{lede}</p> : null}
    </header>
  );
}
