# Project progress

Last updated: 2026-12-20

## Project status

**Current stage:** Stage 4 — secure manual reservation request backend merged; guest and staff reservation experiences are next. PR #16 is merged as `e876677dd87f905761156860f8f91626da368ba0`. Stage 3 public pages are merged in PR #10 (`c60418aa7fd3befe3caef1ecb51c13a72cc829fe`); the core schema is merged in PR #13 (`59307cbf1a6120f2d1bd60077d872ebe30079a15`), and integrity coverage is merged in PR #15 (`a4d7b6390e4f6ea360a30366b98d1ae9e71ac7d3`). This remains a no-cost development prototype using synthetic data only. Stage 0 management approvals remain open.

| Area | Status | Evidence / next step |
|---|---|---|
| Documentation baseline | MERGED | PRs #1–#4 merged to main. |
| Stage 0 exit gate | NOT PASSED | Management approvals and production readiness items remain open. |
| Stage 1 application foundation | MERGED | PRs #5 and #6 merged to main. |
| Stage 2 design system | MERGED | PRs #7–#9 merged; automated checks passed on PR #8 final head. Manual accessibility, visual and real-device performance checks remain open. |
| Stage 2 responsive primitives and homepage adoption | MERGED | PR #8 merged as `6297bacc`. Responsive navigation, status notice, skeleton, homepage adoption and mobile navigation E2E coverage are in main. |
| Stage 3 public pages | MERGED | PR #10 merged as `c60418aa7fd3befe3caef1ecb51c13a72cc829fe`; public route shells and shared layout are in main. Manual accessibility, visual and real-device performance checks remain open. |
| Stage 4 database contract | IMPLEMENTED | `docs/database.md` records the property-scoped schema, reservation lifecycle, RLS, pricing and DB test requirements from Master Brief v2. |
| Stage 4 SQL migrations | MERGED; INITIAL CI PASSED | PR #13 merged after the local Supabase stack started, migration applied, pgTAP contract tests passed, and all quality checks passed. This is the initial schema foundation, not a complete reservation workflow. |
| Stage 4 database integrity coverage | MERGED | PR #15 merged as `a4d7b6390e4f6ea360a30366b98d1ae9e71ac7d3`; all CI steps passed, including local migration and 23 pgTAP assertions. Runtime role-isolation and concurrent allocation behavior still need dedicated tests. |
| Stage 4 pricing engine | MERGED | PR #12 merged after all 13 CI steps passed. Pure decimal-safe quote calculator and unit tests; no rates, taxes or service charges are activated or assumed. |
| Stage 4 guest request backend | MERGED; CI PASSED | PR #16 merged as `e876677dd87f905761156860f8f91626da368ba0`. Adds atomic Path 2 request creation, Turnstile verification, origin validation, payload-bound idempotency, keyed rate limiting, hashed guest status tokens and a minimal status API. No room is assigned or inventory held. Endpoints remain disabled until approved configuration and active room categories exist. |
| Stage 4 guest reservation experience | IN PROGRESS | Adds an accessible responsive request form, active non-placeholder room-category read endpoint, Turnstile integration, request acknowledgement and private status page. Adds a database-backed rate limit for status lookups. Both UI and API require explicit privacy-notice approval; Turnstile and room-category reads are not loaded before approval. Pending CI and security review. |
| PR #16 automated verification | PASSED | Run #84 on final PR head `d6f0c189c1b477b3bfd00818c93a202ba88cfc09` passed local Supabase startup, migration/pgTAP contract tests, formatting, lint, TypeScript, unit tests, Playwright E2E and production build. |
| Dependency lockfile | BLOCKED | CI still generates a temporary lockfile; commit and review a package-lock.json before relying on reproducible dependency resolution. |
| Accessibility | PARTIALLY IMPLEMENTED | Focus styles, labels, semantic navigation, reduced-motion handling and mobile menu coverage exist. Automated WCAG/axe and manual assistive-technology checks remain outstanding. |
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
- Do not describe the prototype as a production booking platform or claim management-dependent facts are verified.

## Next actions

1. Build the premium guest request form and private status-link experience without displaying unverified rates or implying a request is a booking.
2. Build the staff request inbox and permission-checked accept/decline/alternative workflow; confirm allocations transactionally.
3. Add notification outbox delivery, expiry/reminder processing and runtime role-isolation/concurrency tests.
4. Complete accessibility, visual and real-device performance audits; address the dependency lockfile and Cloudflare compatibility before deployment.
5. Keep management-dependent decisions and the Stage 0 exit gate open.

## Pull request history

- PRs #1–#4: merged.
- PR #5: Stage 1 application foundation — merged.
- PR #6: post-merge TypeScript CI corrections — merged.
- PR #7: Stage 2 design-system foundations — merged; all CI checks passed.
- PR #8: responsive primitives, homepage adoption and mobile navigation E2E coverage — merged; final CI passed all 13 workflow steps.
- PR #10: Stage 3 public website — merged.
- PR #12: deterministic Stage 4 pricing engine — merged after all 13 CI steps passed.
- PR #13: Stage 4 core database schema and pgTAP CI — merged as `59307cbf1a6120f2d1bd60077d872ebe30079a15`; all CI steps passed.
- PR #14: progress record for PR #13 merge and CI verification — merged.
- PR #15: expanded Stage 4 database integrity pgTAP assertions — merged as `a4d7b6390e4f6ea360a30366b98d1ae9e71ac7d3`; all 16 CI steps passed.
- PR #16: atomic guest reservation request backend — merged as `e876677dd87f905761156860f8f91626da368ba0`; all CI checks passed on the final PR head.
