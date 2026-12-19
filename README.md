# Eastern Palace Hotel

A mobile-first hotel website and operations platform for Eastern Palace Hotel in Bududa, Uganda.

> **Project status:** Application foundation merged; Stage 2 design-system work is in progress on a feature branch. This remains a development prototype, not a live hotel service.

## Project principles

- Follow the approved Master Project Brief and record changes as decisions.
- Do not invent hotel facts. Unverified rooms, rates, menus, opening hours, policies, contacts, directions, facilities and photography must remain marked `DEV_PLACEHOLDER` until confirmed by hotel management.
- Build a modular monolith. Do not introduce microservices or broad PMS features without an approved need.
- Keep guest-facing booking language accurate: a submitted request is not a confirmed booking.
- Protect guest data, secrets and production systems.
- Verify current official framework and service documentation before selecting or pinning versions.

## Planned architecture

- Next.js App Router, React and strict TypeScript
- Tailwind CSS
- Supabase PostgreSQL and staff authentication with row-level security
- Cloudflare R2 for media storage
- Zod for validation
- Vitest, Playwright, pgTAP/SQL tests and accessibility checks
- Transactional email and WhatsApp click-to-chat integrations

Version numbers, service limits, pricing and deployment regions are assumptions until verified during the foundation stage.

## Delivery approach

The project is planned as staged delivery:

1. Discovery and requirements
2. Technical foundation
3. Design system
4. Public website
5. Database and reservation engine
6. Admin dashboard and operations
7. Testing, launch readiness and production release

The planning estimate is 10–14 weeks part-time and is subject to discovery and access to verified hotel information.

## Working with this repository

The initial commit is documentation only. After it, work happens on feature branches and is merged through pull requests. Do not push directly to `main`.

See [the project documentation](docs/README.md) for the project brief, roadmap, requirements register, learning path and contribution rules.
