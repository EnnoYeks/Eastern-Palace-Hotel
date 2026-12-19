# Project progress

Last updated: 2026-12-20

## Project status

**Current stage:** Stage 4 — database and reservation foundations in progress. Stage 3 public pages are merged in PR #10 (`c60418aa7fd3befe3caef1ecb51c13a72cc829fe`). This remains a no-cost development prototype using synthetic data only. Stage 0 management approvals remain open.

| Area | Status | Evidence / next step |
|---|---|---|
| Documentation baseline | MERGED | PRs #1–#4 merged to main. |
| Stage 0 exit gate | NOT PASSED | Management approvals and production readiness items remain open. |
| Stage 1 application foundation | MERGED | PRs #5 and #6 merged to main. |
| Stage 2 design system | MERGED | PRs #7–#9 merged; automated checks passed on PR #8 final head. Manual accessibility, visual and real-device performance checks remain open. |
| Stage 2 responsive primitives and homepage adoption | MERGED | PR #8 merged as `6297bacc`. Responsive navigation, status notice, skeleton, homepage adoption and mobile navigation E2E coverage are in main. |
| Stage 3 public pages | MERGED | PR #10 merged as `c60418aa7fd3befe3caef1ecb51c13a72cc829fe`; public route shells and shared layout are in main. Manual accessibility, visual and real-device performance checks remain open. |
| Stage 4 database contract | IMPLEMENTED BUT UNTESTED | `docs/database.md` records the property-scoped schema, reservation lifecycle, RLS, pricing and DB test requirements from Master Brief v2. Documentation only; no SQL migration has been generated or applied. |
| Stage 4 SQL migrations | BLOCKED | Supabase CLI is not installed in the available runtime and outbound network access is unavailable; no migration has been generated or applied. No Eastern Palace Hotel Supabase project exists. |\n| Stage 4 pricing engine | IMPLEMENTED — CI PENDING | Pure decimal-safe quote calculator and unit tests added on `feat/stage-4-pricing-engine`. No rates, taxes or service charges are activated or assumed; CI verification is pending.
| PR #8 automated verification | PASSED | Clean install, Supabase config validation, Prettier, lint, TypeScript, unit tests, Playwright E2E and production build all passed on the final PR head. |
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

1. Generate the Stage 4 migration with `supabase migration new` in a local Supabase CLI workspace.
2. Implement the property-scoped core schema, safe defaults, RLS and double-booking exclusion constraint.
3. Add pgTAP/SQL tests for RLS, property isolation, checkout-exclusive dates, idempotency and allocation concurrency.
4. Generate TypeScript database types and run local DB tests, lint, typecheck, unit tests, E2E and build.
5. Keep management-dependent decisions and the Stage 0 exit gate open.
## Pull request history

- PRs #1–#4: merged.
- PR #5: Stage 1 application foundation — merged.
- PR #6: post-merge TypeScript CI corrections — merged.
- PR #7: Stage 2 design-system foundations — merged; all CI checks passed.
- PR #8: responsive primitives, homepage adoption and mobile navigation E2E coverage — merged; final CI passed all 13 workflow steps.
- PR #10: Stage 3 public website — merged.
- Stage 4: database contract and boundary ADR on `feat/stage-4-database-foundation`; SQL implementation is not yet claimed.
\n- Stage 4 pricing engine: `feat/stage-4-pricing-engine`; pure calculation and unit tests added; CI pending.\n