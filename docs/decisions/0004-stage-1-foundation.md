# ADR 0004: Stage 1 application foundation

- Status: Proposed in PR
- Date: 2026-12-19

## Context

The documentation baseline is complete, but management-dependent Stage 0 approvals remain open. A local-only, synthetic-data application shell can be built without provisioning production services or inventing hotel facts.

## Decision

- Start with Next.js App Router, React, strict TypeScript, Tailwind CSS v4 and Zod.
- Validate environment variables at application startup while keeping integrations optional.
- Include ESLint, Prettier, Vitest, Playwright and GitHub Actions quality checks.
- Include a local-only Supabase CLI configuration. No hosted project is linked or provisioned.
- Add Sentry initialization hooks that remain disabled unless approved DSNs are configured. Do not create a Sentry project or upload source maps.
- Use a restrained mobile-first visual shell with no unverified hotel imagery, room inventory, prices, menus, contact details or policies.
- Do not accept bookings or enquiries in this scaffold.
- Keep Cloudflare vinext as the zero-cost Workers candidate. Cloudflare lists App Router, Server Actions and Route Handlers as supported; evaluate the actual compatibility check and Worker build before deployment.
- Do not provision Supabase, R2, hosting, a domain or paid services in this stage.

## Consequences

Local development can start without service credentials or real guest data. The npm lockfile must be generated and committed before merge. Stage 0 production approvals remain open.

## References

- https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/
- https://github.com/cloudflare/vinext
- https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation
- https://supabase.com/docs/guides/local-development/cli/config
