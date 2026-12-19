# Design system

This document defines the shared visual and interaction foundations for the Eastern Palace Hotel web experience.

## Design direction

Use a restrained, premium hospitality style rather than a generic dashboard aesthetic:

- Deep charcoal backgrounds, warm ivory text and muted champagne accents.
- Clear editorial typography with generous spacing and calm hierarchy.
- Subtle translucent surfaces; avoid excessive blur, glow and decorative effects.
- Mobile-first layouts that remain comfortable on mid-range Android devices and weak connections.
- Do not publish unverified hotel facts, imagery, prices, facilities or policies. Use clearly labelled development placeholders until management approval.

## Tokens

The canonical tokens live in `src/app/globals.css`.

| Token group | Examples | Purpose |
| --- | --- | --- |
| Brand | `--background`, `--surface`, `--foreground`, `--accent` | Core visual identity |
| Semantic | `--color-bg`, `--color-text-muted`, `--color-danger` | Meaning-based component styling |
| Shape | `--radius-sm`, `--radius-md`, `--radius-lg` | Consistent corners |
| Effects | `--focus-ring`, `--shadow-panel` | Accessible focus and restrained elevation |
| Layout | `--content-width` | Shared content measure |

Prefer semantic tokens in new components. Existing brand variables remain available for compatibility with the prototype homepage.

## UI primitives

Import shared primitives from `@/components/ui`:

- `Button`: primary, secondary and quiet variants; native button attributes and disabled state are preserved.
- `Surface`: consistent panel surface with optional interactive hover treatment.
- `SectionHeading`: consistent eyebrow, heading and supporting copy hierarchy.
- `TextField`: associated label, optional hint and error message, generated ID and accessible error state.

Keep primitives intentionally small. Add variants only when a real page needs them; avoid building an oversized component framework.

## Accessibility and interaction

- Use semantic HTML and native controls wherever possible.
- Every form control must have a programmatic label.
- Keep keyboard focus visible; never remove focus indication without a replacement.
- Communicate errors in text, not colour alone.
- Respect `prefers-reduced-motion`.
- Maintain readable contrast and comfortable touch targets.
- Do not use hover as the only way to reveal important information.
- Check keyboard order, zoom/reflow and screen-reader names during page QA.

## Responsive and performance rules

- Design from narrow mobile widths upward.
- Avoid fixed-width page layouts and horizontal overflow.
- Keep animation short and limited to transform/opacity where practical.
- Avoid shipping large decorative images or client-side libraries for simple UI.
- Test on a mid-range Android viewport and throttle network conditions during public-page QA.

## Status

The tokens and first reusable primitives are the initial Stage 2 foundation. Page-by-page adoption, visual QA, component tests and contrast verification remain part of the stage and must be completed before calling the design system finished.
