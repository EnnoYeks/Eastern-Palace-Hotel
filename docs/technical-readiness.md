# Technical readiness and service verification

Last reviewed: 2026-12-19

This document records official-documentation checks and implementation gates. It is not a claim that any service has been provisioned or tested in production.

## Architecture baseline

| Area | Proposed choice | Current status | Gate before implementation |
|---|---|---|---|
| Web application | Next.js App Router, React, strict TypeScript | CONFIRMED IN BRIEF; VERSION TO PIN AT SCAFFOLD | Use current supported Node.js LTS; pin dependencies and lockfile. |
| Styling | Tailwind CSS | CONFIRMED IN BRIEF | Establish tokens and accessible components before page implementation. |
| Database and auth | Supabase PostgreSQL and Auth with RLS | CONFIRMED IN BRIEF; PROJECT NOT CREATED | Hotel-controlled organization, budget, region and account approval required. |
| Object storage | Cloudflare R2 | CONFIRMED IN BRIEF; BUCKET NOT CREATED | Hotel-controlled Cloudflare account, bucket ownership, location and access model required. |
| Hosting | Vercel remains the candidate from the brief | NOT YET APPROVED/PROVISIONED | Hobby is restricted to personal/non-commercial use and is not suitable for the hotel's commercial production site. Pro starts at US$20/month with included usage credit; additional usage and taxes may apply. Obtain hotel-owner approval for a paid plan or evaluate another host before production. |
| Validation | Zod | PLANNED | Validate every server action/API boundary. |
| Unit tests | Vitest | PLANNED | Run in CI on every pull request. |
| Browser tests | Playwright | PLANNED | Include guest and staff workflows, network failures and mobile viewport. |
| Database tests | pgTAP / SQL tests | PLANNED | Verify RLS, role boundaries, idempotency and reservation-overlap constraints. |
| Accessibility | axe plus manual checks | PLANNED | Automated checks plus keyboard and screen-reader review. |
| Monitoring | Sentry | PLANNED | Confirm hotel-owned account, privacy-safe event filtering and budget. |
| Email / WhatsApp | Provider to be selected | BLOCKED ON HOTEL OWNERSHIP | Use only hotel-authorized sender identity and approved contact details. |

## Region and latency strategy

Supabase offers specific AWS regions including Frankfurt (`eu-central-1`), Mumbai (`ap-south-1`) and Singapore (`ap-southeast-1`). A Supabase project has one primary region. The selected region cannot be changed in place; moving requires a new project and migration.

For a hotel serving guests and staff in Uganda, do not select a region solely by map distance or a generic "closest" label. Before provisioning:

1. Measure HTTPS and database connection latency from Uganda to the shortlisted regions using a small, non-production test.
2. Compare the chosen hosting provider's function-region availability and latency to the same database region.
3. Review vendor data-processing terms, subprocessors, data transfer and the hotel's applicable privacy obligations.
4. Record the owner-approved region and rationale in ADR 0003.

Vercel's documentation says functions should generally run near their data source. Its static CDN content is globally distributed, so public static assets do not require the database region to be near every visitor.

## PostgreSQL extension verification

Supabase's official PostgreSQL Extensions overview lists `btree_gist` among its pre-configured extensions. This supports the planned GiST exclusion-constraint approach for preventing overlapping room allocations. The extension is not enabled or tested in a hotel project because no project exists yet. During database setup, explicitly enable it in the `extensions` schema where supported, then run the migration and reservation-overlap tests against the actual project before treating the constraint as verified.

Reference: https://supabase.com/docs/guides/database/extensions

## Supabase ownership, plan and backup gates

- A Supabase project must be created under a hotel-controlled organization, not a developer's personal organization or another product's organization.
- The connected developer account currently has a Free organization and existing projects for unrelated products. These are not to be reused for Eastern Palace Hotel.
- Supabase Free permits experimentation but may pause projects after seven days of low activity and does not include automatic database backups. Do not treat it as a production continuity plan.
- Before production, the hotel owner must approve a plan that includes suitable backups, restore procedures, monitoring and recurring cost.
- Keep the service-role key and database credentials server-side only. Never commit them to Git or expose them to the browser.

## Hosting plan and commercial-use gate

Vercel's current Terms of Service restrict the Hobby plan to personal or non-commercial use. The hotel's commercial production deployment must not rely on Hobby. Vercel currently lists Pro at US$20/month, including US$20 in usage credit; additional usage and applicable taxes may increase the bill. This is a pricing snapshot, not an approved budget or commitment. Before production, the hotel owner must approve the hosting account and plan, spend controls and domain ownership, or approve an alternative host.

References:
- https://vercel.com/legal/terms
- https://vercel.com/pricing
- https://vercel.com/docs/plans/hobby

## Cloudflare R2

Cloudflare R2 supports automatic bucket location and optional location hints. Automatic selects a location based on the create request; a location hint is best-effort and does not guarantee exact physical placement or legal data residency.

Create a hotel-specific bucket only in the hotel's Cloudflare account. Define private-by-default access, signed upload/download flows, file-type and size validation, malware/content review expectations, retention and deletion procedures before accepting guest or staff uploads.

## Environments and release controls

Before the first deploy, document:

- Development, preview and production environment separation.
- Separate credentials and least-privilege access for each environment.
- Protected `main` branch and pull-request review.
- CI checks: formatting/lint, TypeScript, unit tests, database tests, Playwright, accessibility and dependency/security checks.
- Migration policy: forward-only reviewed migrations, backup before risky changes, and a tested restore procedure.
- Preview environments must use synthetic data and must not access production guest records.
- Production deployment requires an owner-approved domain, account and release checklist.

## Current readiness result

**NOT READY TO PROVISION PRODUCTION SERVICES.**

The architecture is technically plausible and official documentation has been checked. Still required: hotel account ownership, approved budget, measured region selection, data-processing review, and backup/restore plan. `btree_gist` is documented as pre-configured by Supabase, but enabling it and verifying the actual exclusion-constraint migration remain implementation-time checks. No Supabase project, R2 bucket, hosting project, domain or application deployment has been created for this hotel.

## Official references

- Next.js installation and system requirements: https://nextjs.org/docs/app/getting-started/installation
- Next.js deployment options: https://nextjs.org/docs/app/getting-started/deploying
- Supabase available regions: https://supabase.com/docs/guides/platform/regions
- Supabase Free project pausing: https://supabase.com/docs/guides/platform/free-project-pausing
- Supabase database backups: https://supabase.com/docs/guides/platform/backups
- Supabase production checklist: https://supabase.com/docs/guides/deployment/going-into-prod
- Vercel function regions: https://vercel.com/docs/functions/configuring-functions/region
- Vercel regions: https://vercel.com/docs/regions
- Cloudflare R2 data location: https://developers.cloudflare.com/r2/reference/data-location/
