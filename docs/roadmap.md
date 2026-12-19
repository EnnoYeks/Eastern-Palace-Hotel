# Roadmap

The 10–14 week part-time estimate is provisional. Each stage has an exit gate; dates must not override quality or missing approvals.

| Stage | Focus | Exit gate |
|---|---|---|
| 0 | Discovery and requirements | Requirements register, user journeys, acceptance criteria and unresolved questions documented. |
| 1 | Technical foundation | Current versions verified and pinned; app scaffold, lint/typecheck/test setup, environment validation, Supabase local workflow and CI working. |
| 2 | Design system | Responsive tokens and components, accessibility checks, documented patterns and verified brand inputs or placeholders. |
| 3 | Public website | Public pages, forms, SEO, performance and verified content workflow implemented. |
| 4 | Database and reservation engine | Reviewed migrations, pricing rules, request flow, database concurrency protection and SQL tests. |
| 5 | Admin and operations | Staff roles, permissions, request/enquiry inbox, content/media workflows and audit trail. |
| 6 | QA and hardening | Unit, database, E2E, accessibility, security and weak-connectivity checks pass. |
| 7 | Launch | Hotel-approved content, accounts, backups, privacy/legal review, operational training and launch gate completed. |

## Milestone sequencing

**Milestone 1:** Public website, manual request flow, WhatsApp links, staff authentication, settings, media library, core content, enquiries and request inbox. Include a basic read-only availability table and room active/out-of-service toggle.

**Milestone 2:** Full interactive calendar, date-range room blocks and availability-based booking path after operational readiness and management decisions.

**Later phases:** Payment aggregation and broader hotel-management capabilities only after a documented need and approval.

## Release discipline

No application feature work before the foundation PR is reviewed and merged. Every stage updates `docs/PROGRESS.md` and its relevant technical documentation.
