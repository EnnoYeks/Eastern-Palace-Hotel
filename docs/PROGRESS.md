# Project progress

Last updated: 2026-12-20

## Project status

**Current stage:** Stage 4 — guest request flow, staff reservation backend, staff sign-in/MFA, reservation inbox and external-integration architecture are merged. PR #21 merged as `713d2fcf1b63c3972937929bbff57ade67c98e2b`; PR #23 recorded the merge and was merged as `be94637b00780b11ba9f0aa6ecc1154b366fa85c`. PR #24 merged the transactional notification outbox and database delivery lifecycle. PR #25 merged the provider-neutral worker engine as `3a49ecec69bc852825398e71af987e71675f60be`. Channel-scoped database claiming is under review in PR #26; the PostgREST store and protected provider-disabled invocation contract are under implementation on `feat/notification-worker-database-store`. The project remains a no-cost development prototype using synthetic data only. Stage 0 management approvals remain open. PR #28 connects the provider-neutral worker to the channel-scoped database queue; its first full CI run exposed Vitest-only module resolution failures, now corrected with explicit test aliases and a test-only `server-only` shim. A fresh full CI pass is required before merge.

| Area | Status | Evidence / next step |
|---|---|---|
| Documentation baseline | MERGED | PRs #1–#4 merged to main. |
| Stage 0 exit gate | NOT PASSED | Management approvals and production readiness items remain open. |
| Stage 1 application foundation | MERGED | PRs #5 and #6 merged to main. |
| Stage 2 design system | MERGED | PRs #7–#9 merged; automated checks passed on PR #8 final head. Manual accessibility, visual and real-device performance checks remain open. |
| Stage 3 public pages | MERGED | PR #10 merged; manual accessibility, visual and real-device performance checks remain open. |
| Stage 4 database contract and SQL migrations | MERGED | PR #11 documented the contract; PR #13 merged the initial schema and RLS foundation. |
| Stage 4 database integrity coverage | MERGED | PR #15 expanded pgTAP coverage; runtime role-isolation and concurrent allocation behavior still need dedicated tests. |
| Stage 4 pricing engine | MERGED | PR #12 added deterministic quote calculation. No rates, taxes or service charges are activated or assumed. |
| Stage 4 guest request backend | MERGED | PR #16 added atomic Path 2 request creation, Turnstile verification, origin validation, payload-bound idempotency, keyed rate limiting, hashed guest status tokens and a minimal status API. No room is assigned or inventory held. Endpoints remain disabled until approved configuration and active room categories exist. |
| Stage 4 guest reservation experience | MERGED; CI PASSED | PR #18 merged as `f6514bad409947f169226cc95eb2459c7d5c661a`. Adds responsive accessible manual request form, active room-category read endpoint, Turnstile integration, request acknowledgement, private status page and database-backed status lookup rate limiting. Privacy approval and required service configuration remain explicit gates. |
| PR #18 automated verification | PASSED | CI run #108 passed local Supabase startup and database contract tests, formatting, lint, TypeScript, unit tests, Playwright E2E and production build on final PR head `146ee45a699c99385b2d50be726f67024fab630a`. |
| Stage 4 staff reservation workflow | MERGED; CI PASSED | PR #20 merged as `5468f0682227a28818e33323bdae84bb27285a1c`. All 16 CI steps passed on final head, including local Supabase migration and pgTAP contract tests, formatting, lint, typecheck, unit tests, Playwright and production build. Backend includes property-scoped staff authorization, owner/manager AAL2 enforcement, advisory room candidates and atomic decisions with idempotency, conflict checks, reservation events and audit logs. |
| Stage 4 staff console | MERGED; CI PASSED | PR #21 merged as `713d2fcf1b63c3972937929bbff57ade67c98e2b`. Adds password sign-in through Supabase Auth, HttpOnly access/refresh cookies, refresh rotation, TOTP enrollment/challenge/verification, private responsive inbox, guest/request detail, advisory room selection and confirm/decline/alternative actions. All CI steps passed on exact head `88aa965164e9a00ba4e5a34086738c00c38f06bc`, including clean install, local Supabase/pgTAP, format, lint, typecheck, unit tests, Playwright and production build.
| Notification outbox and delivery lifecycle | MERGED; CI PASSED | PR #24 added transactional event capture, durable delivery rows, service-only claim/finish RPCs, leases and bounded attempts. No provider sends are active.
| Provider-neutral notification worker | MERGED; CI PASSED | PR #25 merged as `3a49ecec69bc852825398e71af987e71675f60be`. The worker handles adapter allowlisting, bounded batches, retry backoff, safe errors and lease-safe completion. No adapters or scheduler are registered.
| Dependency lockfile | ADDED; CLEAN INSTALL PASSED | `package-lock.json` committed with PR #21; CI clean-install verification passed on final head. |
| Accessibility | PARTIALLY IMPLEMENTED | Semantic navigation, labels, focus styles and reduced-motion handling exist. Automated WCAG/axe and manual assistive-technology checks remain outstanding. |
| Performance | NOT YET AUDITED | No real-device or throttled-network measurements yet. |
| SEO | PARTIALLY IMPLEMENTED | Base metadata exists; page-specific metadata, sitemap, robots and structured data remain future work. |
| Cloudflare compatibility | PARTIALLY VERIFIED | Verify app-specific compatibility and Worker build before deployment. |
| Supabase / R2 hosted services | NOT PROVISIONED | Synthetic data only; no hosted services or credentials. |
| Hotel operational facts | BLOCKED | No management access; keep unknowns clearly marked and do not publish assumptions. |

## Decisions

- Repository remains public (ADR 0001).
- Phase 1 accommodation flow remains manual request and staff confirmation (ADR 0002).
- `pending_blocks_inventory=false` and `path1_enabled=false` until management approves otherwise.
- Tax/service-charge behavior, currency policy, rates and inventory values remain unconfigured pending management/accounting approval.
- Development target remains US$0 recurring spend; free tiers are prototype candidates, not production guarantees.
- All changes use feature branches and PRs; never push directly to main.
- No paid plan, domain, production service or real guest data is authorized.
- A guest request is not a booking; no physical room is assigned and inventory is not held by the current guest flow.
- Do not describe the prototype as a production booking platform or claim management-dependent facts are verified.

## Next actions

1. Complete full CI and merge PR #28 only after all required checks pass; keep the adapter registry empty and dispatch disabled.
2. Build the admin Integrations Hub with independently switchable provider connections and connection-health visibility. Keep all external providers disabled until hotel approval and credentials exist.
3. Add Google Calendar outbound projection for staff-approved confirmed reservations; calendar remains a projection, never the inventory authority. Preserve the planned Outlook/iCalendar adapter contract.
4. Add runtime role-isolation and concurrent-allocation tests, then complete accessibility, visual and real-device performance audits.
5. Verify Cloudflare Worker compatibility before deployment. Keep management-dependent decisions and the Stage 0 exit gate open.

## Pull request history

- PRs #1–#4: merged.
- PRs #5–#6: Stage 1 foundation and TypeScript CI corrections — merged.
- PRs #7–#9: Stage 2 design system and progress records — merged.
- PR #10: Stage 3 public website — merged.
- PR #11: Stage 4 database contract documentation — merged.
- PR #12: deterministic Stage 4 pricing engine — merged.
- PR #13: Stage 4 core database schema and pgTAP checks — merged.
- PR #14: progress record for PR #13 — merged.
- PR #15: expanded Stage 4 database integrity tests — merged.
- PR #16: atomic guest reservation request backend — merged.
- PR #17: progress record — merged.
- PR #18: premium guest reservation request experience — merged as `f6514bad409947f169226cc95eb2459c7d5c661a`; all 16 CI job steps passed on final PR head.
- PR #19: record PR #18 merge and next steps — merged as `80f281eea424058b1b6af83502e676bd681ec207`; all CI checks passed.
- PR #20: secure staff reservation inbox and decision workflow — merged as `5468f0682227a28818e33323bdae84bb27285a1c`; all 16 CI steps passed on final PR head.
- PR #21: premium staff sign-in, MFA and reservation inbox — merged as `713d2fcf1b63c3972937929bbff57ade67c98e2b`; all 16 CI steps passed on exact final head `88aa965164e9a00ba4e5a34086738c00c38f06bc` (run `50593637769`).
- PR #22: external integrations and notification architecture — merged; documents Google Calendar/Outlook, iCalendar, email and WhatsApp adapters, transactional outbox, idempotent delivery and privacy/security boundaries.
- PR #24: transactional notification outbox and delivery lifecycle — merged; all 16 CI steps passed.
- PR #25: provider-neutral notification delivery worker — merged as `3a49ecec69bc852825398e71af987e71675f60be`; all 16 CI steps passed on final head `cae35f613ca375024b7c959fbd0c9873620ae4a4`.
- PR #26: channel-scoped notification claim RPC and pgTAP coverage — merged as `e4d48a4a65e54e5e5d995275f81bff47992ecf64`; all 16 CI steps passed, including 81 pgTAP assertions.
- PR #27: initial notification worker database-store attempt — closed and superseded because it targeted a feature branch and did not receive the required base-branch CI run.
- PR #28: service-only PostgREST notification store and protected provider-disabled dispatch endpoint — open; formatting corrected, full CI rerun required before merge.
