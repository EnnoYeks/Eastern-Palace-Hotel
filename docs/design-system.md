# Design system

This document defines the shared visual and interaction foundations for the Eastern Palace Hotel web experience.

## Design direction

Use a restrained hospitality style rather than a generic dashboard aesthetic:

- Deep charcoal backgrounds, warm ivory text and muted champagne accents.
- Editorial typography with a clear hierarchy and measured spacing.
- Translucent surfaces only where they add depth; avoid blur and glow as decoration.
- Mobile-first layouts for mid-range Android devices and weak connections.
- Never publish unverified hotel facts, imagery, prices, facilities or policies. Use clearly labelled development placeholders until management approval.

## Tokens

The canonical tokens live in `src/app/globals.css`.

| Token group | Examples | Purpose |
| --- | --- | --- |
| Brand | `--background`, `--surface`, `--foreground`, `--accent` | Core visual identity |
| Semantic | `--color-bg`, `--color-text-muted`, `--color-danger` | Meaning-based component styling |
| Shape | `--radius-sm`, `--radius-md`, `--radius-lg` | Consistent corners |
| Effects | `--focus-ring`, `--shadow-panel` | Focus and restrained elevation |
| Layout | `--content-width` | Shared content measure |

Prefer semantic tokens in new components. Brand variables remain available for compatibility with the prototype homepage.

## UI primitives

Import from `@/components/ui`:

- `Button`: primary, secondary and quiet variants; preserves native button attributes and disabled state.
- `Surface`: reusable panel with optional interactive hover treatment.
- `SectionHeading`: eyebrow, heading and supporting-copy hierarchy.
- `TextField`: associated label, optional hint/error, generated ID and accessible error state.
- `SiteNavigation`: responsive desktop navigation and a native, keyboard-operable mobile disclosure menu.
- `StatusNotice`: informational, warning and success messages with text labels and semantic roles.
- `Skeleton`: lightweight decorative loading placeholder, hidden from assistive technology.

Keep primitives small. Add variants only when a real page needs them; avoid building an oversized component framework.

## Accessibility and interaction

- Use semantic HTML and native controls wherever possible.
- Every form control needs a programmatic label.
- Preserve visible keyboard focus and logical focus order.
- Communicate status and errors in text, not colour alone.
- Respect `prefers-reduced-motion`; decorative loading animation stops when reduced motion is requested.
- Keep interactive targets at least 44 CSS pixels where practical.
- Never use hover as the only way to reveal important information.
- Test keyboard use, zoom/reflow, screen-reader names and colour contrast before launch.

## Responsive and performance rules

- Design from narrow mobile widths upward; check 320–360 CSS pixel widths.
- Avoid fixed-width page layouts and horizontal overflow.
- Keep animation short and limited to transform/opacity where practical.
- Avoid large decorative images or client-side libraries for simple UI.
- Test on a mid-range Android viewport and throttle network conditions during public-page QA.

## Stage 2 verification status

- Shared tokens and primitives: implemented.
- Public homepage adoption: implemented for responsive navigation and prototype status.
- Mobile navigation E2E coverage: added to Playwright.
- Automated WCAG/axe scan and manual screen-reader/contrast review: not yet run.
- Real-device performance and visual QA: not yet run.

Stage 2 must not be called fully verified until the outstanding accessibility and real-device checks have evidence.


## Stage 3 public page patterns

- Public routes share `PublicPage` and `PlaceholderPanel` components to keep the information hierarchy consistent without turning every section into a generic card.
- Navigation uses real route links for Home, About, Accommodation, Facilities, Restaurant, Events, Gallery and Contact.
- Each public page has a unique title and description. Global Open Graph and Twitter metadata use only verified brand/site identity text.
- Search indexing remains disabled in the development preview until hotel content, canonical domain and launch approval are confirmed.
- Every public page includes a visible-on-focus skip link, a single page-level H1 and a clearly labelled development-status notice.
- Do not add phone, WhatsApp, map, booking, menu, room or event details until the hotel confirms the values and the relevant owner approves publication.
