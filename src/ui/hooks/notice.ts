import { createContext, useContext } from 'react';
import type { Route } from '../router';

export interface Notice {
  readonly text: string;
  /** Shown only while this route is open; navigating elsewhere clears it. */
  readonly route: Route;
}

export const NoticeContext = createContext<(notice: Notice) => void>(() => undefined);

/** Posts a short, polite status message (announced to screen readers). */
export function useNotify(): (notice: Notice) => void {
  return useContext(NoticeContext);
}
