import type { ReactNode } from 'react';

/** A keyboard key, shown in the UI so shortcuts are discoverable without a help page. */
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex min-w-[1.6em] items-center justify-center rounded border border-b-2 border-hairline bg-paper px-1.5 py-px font-sans text-xs font-medium text-ink-muted">
      {children}
    </kbd>
  );
}
