import type { ComponentProps } from 'react';
import { hrefFor, type Route } from '../router';

/** A real <a href="#/…">, so links keep native behaviour (new tab, middle-click, keyboard). */
export function Link({ to, ...rest }: { to: Route } & Omit<ComponentProps<'a'>, 'href'>) {
  return <a href={hrefFor(to)} {...rest} />;
}
