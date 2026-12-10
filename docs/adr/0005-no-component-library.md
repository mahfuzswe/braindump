# 0005. No component library: hand-built primitives on Tailwind

Date: 2026-12-10

## Status

Accepted

## Context

The app should feel like good paper and a quiet room — not a SaaS dashboard. Component kits (MUI,
Chakra, a wholesale shadcn install) bring a recognisable visual default, a large surface we would
spend effort overriding, and bundle weight against a ~150 KB budget. Ebb needs about eight
primitives: Button, Field, Card, Dialog, Toggle, Chart, Kbd, Toast.

The cost of building our own is accessibility: kits encode a lot of ARIA and focus behaviour.

## Decision

- Use **Tailwind CSS v4** for utilities, with design tokens (colour, type, space, motion) defined
  once as CSS custom properties in `ui/styles/index.css` via `@theme`, so light and dark themes
  are a token swap.
- **Hand-build each primitive** in `ui/primitives/` only when a screen needs it. Each one uses the
  native element that already carries the semantics (`<button>`, `<label>` + `<input>`/`<textarea>`,
  `<dialog>`, `<kbd>`) rather than recreating them with `div`s and ARIA.
- Validation messages are tied to inputs with `aria-describedby` and `aria-invalid`.
- Focus rings are always visible on keyboard focus (`:focus-visible`), in both themes.

## Consequences

- The look is ours and the primitives are small; the bundle stays lean.
- Accessibility is our responsibility. The Phase 6 a11y audit checks every primitive, and the two
  tested UI flows (capture, review) assert on roles and labels, not on class names.
- Leaning on native elements (especially `<dialog>`) keeps the hand-built surface small.
