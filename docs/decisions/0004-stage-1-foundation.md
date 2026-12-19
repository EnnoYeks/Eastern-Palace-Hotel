# ADR 0004: Stage 1 application foundation

- Status: Proposed in PR
- Date: 2026-12-19

## Context

The documentation baseline is complete, but management-dependent Stage 0 approvals remain open. A local-only, synthetic-data application shell can be built without provisioning production services or inventing hotel facts.

## Decision

- Start with Next.js App Router, React, strict TypeScript, Tailwind CSS v4 and Zod.
- Keep external integrations optional so the app runs locally without credentials.
- Include lint, typecheck, build and Vitest scripts.
- Use a restrained mobile-first visual shell with no unverified hotel imagery, room inventory, prices, menus, contact details or policies.
- Do not accept bookings or enquiries in this scaffold.
- Keep Cloudflare vinext as the zero-cost Workers candidate. Cloudflare's current guide lists App Router, Server Actions and Route Handlers as supported, but vinext is beta. Run compatibility checks and a real Worker build before deployment.
- Do not provision Supabase, R2, hosting, a domain or paid services in this stage.

## Consequences

Local development can start without service credentials or real guest data. A lockfile and actual CI run remain required before the foundation is considered reproducible. Stage 0 production approvals remain open.

## References

- https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/
- https://github.com/cloudflare/vinext
