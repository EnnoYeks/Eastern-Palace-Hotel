# Project progress

Last updated: 2026-12-20

## Current status

**Current stage:** Stage 4 — reservation request experience, staff reservation workflow, staff sign-in/MFA, notification outbox, provider-neutral delivery foundation and owner/manager Integrations Hub are merged. PRs #1–#38 are merged. WhatsApp Business Platform work is in draft PR #39 on `feat/whatsapp-business-platform`. The branch now includes signed inbound webhooks, private inbox persistence, delivery-status reconciliation, STOP opt-out, owner/manager Meta connection, encrypted token storage, an approval-gated consent-recording API, a property-scoped staff conversation viewer, and a property-scoped template registry with an owner/manager draft-registration UI and API. Draft templates remain pending review and cannot be sent.

The current branch head is tracked by draft PR #39. The Prettier workflow has succeeded on the latest implementation files; the latest PR CI run is `action_required` with no jobs created, while the preceding full CI run remains in local Supabase startup. Exact-head CI is not yet validated.

The project remains a no-cost development prototype using synthetic data only. Stage 0 management approvals remain open. No hotel operational facts, production services, provider credentials, real guest data, paid plans or domain purchases are authorised.

| Area | Status | Evidence / next step |
| --- | --- | --- |
| Documentation baseline | MERGED | PRs #1–#4 merged. |
| Stage 0 exit gate | NOT PASSED | Hotel management approvals and production readiness items remain open. |
| Stage 1 application foundation | MERGED | PRs #5–#6 merged. |
| Stage 2 design system | MERGED | PRs #7–#9 merged; automated CI passed. Manual accessibility and device checks remain open. |
| Stage 3 public website | MERGED | PR #10 merged. Hotel facts remain placeholders pending management verification. |
| Stage 4 database, pricing and guest requests | MERGED | PRs #11–#18 merged. Manual request only; no inventory hold or live payment. |
| Stage 4 staff reservation workflow | MERGED | PRs #20–#21 merged; owner/manager AAL2 and property-scoped authorization. |
| Integrations architecture and notification outbox | MERGED | PRs #22, #24–#26, #28–#33 merged. Provider delivery remains inactive by default. |
| Google Calendar connection and sync controls | MERGED | PRs #34, #36–#38 merged. OAuth and sync remain unconfigured/disabled until hotel approval and credentials. |
| WhatsApp Business inbound and staff inbox | IN IMPLEMENTATION | PR #39 draft. Signed Meta webhook, private idempotent persistence, delivery status reconciliation, STOP opt-out, secure account connection, encrypted credentials, consent API and property-scoped staff inbox viewer. Exact-head CI validation is pending for the newest inbox UI commit. |
| WhatsApp template registry | IMPLEMENTED, META-VERIFIED | Property-scoped registry, owner/manager-only registration UI/API, service-only status sync against the connected WABA, audit events and review-state locking. Missing or disabled Meta templates are paused; no UI action can approve templates manually. |
| WhatsApp outbound messaging | IMPLEMENTED, DEFAULT-OFF | Worker adapter only sends Meta-verified zero-parameter utility templates to guests with current explicit opt-in. Both a deployment kill switch and owner/manager fresh-MFA control are required. No scheduler or live provider credentials are configured. |
| WhatsApp consent notice and staff capture UI | IMPLEMENTED, APPROVAL-GATED | Staff page displays only the exact notice supplied through `WHATSAPP_CONSENT_NOTICE_TEXT` after management approval, then records explicit opt-in with staff identity and notice version. No default wording is supplied. |
| Accessibility | PARTIALLY IMPLEMENTED | Semantic structure, labels, focus styles and reduced-motion support exist. Automated axe/WCAG and manual assistive-technology checks remain outstanding. |
| Performance | NOT YET AUDITED | Real-device and throttled-network measurements remain outstanding. |
| SEO | PARTIALLY IMPLEMENTED | Page metadata and noindex boundaries exist. Sitemap, robots and structured data remain future work. |
| Hosted Supabase / R2 | NOT PROVISIONED | Synthetic local data only; no hosted services or credentials. |
| Hotel operational facts | BLOCKED | No management access. Unknowns remain clearly marked; do not publish assumptions. |

## Decisions and non-negotiable boundaries

- The Master Project Brief dated 19 December 2026 remains the source of truth.
- Use feature branches and pull requests. Never push directly to `main`.
- Phase 1 accommodation flow is a manual request; staff confirmation creates a booking. A guest request is not a booking.
- `pending_blocks_inventory=false` and `path1_enabled=false` until management approves otherwise.
- No rates, taxes, service charges, currency policy, room inventory, contact details or hotel facilities are invented or activated.
- No guest identity-document numbers or payment-card data in Phase 1.
- RLS is default-deny; service-role credentials remain server-only.
- Provider accounts must be hotel-owned. No provider is labelled connected until a real handshake and health check pass.
- Email, WhatsApp and calendar connections require management approval, hotel credentials and explicit operating-cost approval where applicable.
- WhatsApp requires explicit opt-in/opt-out, owner-approved consent wording, approved templates, signed webhook verification and auditable staff handling.
- The WhatsApp staff viewer is read-only. Outbound replies remain disabled until template, consent, delivery and operational policy gates are complete.
- Calendar is a projection only. The hotel database remains the reservation and inventory authority; pending requests are never exported as confirmed stays.
- No paid plan, domain, production service, vendor account, production credential or real guest data is authorised.
- Do not describe the prototype as production-ready or imply that it accepts live bookings.

## Next actions

1. Obtain hotel-approved consent notice wording and configure the hotel-owned Meta app/account before any live activation. The code remains disabled by default.
2. Obtain owner-approved WhatsApp consent notice wording and configure its exact version/text before enabling staff consent capture or outbound delivery.
3. Run full CI on the exact final PR #39 head; keep it draft until implementation and review are complete.
4. Complete runtime role-isolation, concurrent-allocation, accessibility, visual and real-device performance audits.
5. Verify Cloudflare Worker compatibility before any deployment. Keep the Stage 0 management gate open.

## Pull request history

- PRs #1–#4: project baseline and readiness documentation — merged.
- PRs #5–#6: Stage 1 foundation and TypeScript CI corrections — merged.
- PRs #7–#9: Stage 2 design system — merged.
- PR #10: Stage 3 public hotel website — merged.
- PRs #11–#18: database contracts, deterministic pricing and secure guest request flow — merged.
- PRs #20–#21: secure staff reservation workflow and staff console — merged.
- PR #22: external integrations and notification architecture — merged.
- PRs #24–#26 and #28: notification outbox, worker and protected dispatch foundation — merged; no delivery adapters are active.
- PRs #29–#33: Integrations Hub, connection registry, audit, MFA guardrails and encrypted secret vault — merged; no secrets provisioned.
- PR #34: opt-in Google Calendar projection queue — merged.
- PR #36: gated Google Calendar OAuth connection — merged; no app credentials provisioned.
- PR #37: disabled-by-default Google Calendar sync worker — merged; no scheduler or credentials.
- PR #38: owner/manager calendar sync enable/pause controls — merged; sync remains disabled until approved credentials and scheduling exist.
- PR #39: WhatsApp Business Platform — open draft on `feat/whatsapp-business-platform`. Includes signed inbound webhook, private message persistence, status reconciliation, STOP opt-out, owner/manager fresh-MFA Meta account connection, encrypted token storage, consent-recording API, read-only property-scoped staff conversation viewer, and a property-scoped template registry with owner/manager-only draft registration and Meta status sync. Status changes come from the connected Meta account; no template is approved by a browser action. Full CI passed on earlier commit `62af95706979fbea2b86c36946adb7044221da73`; Prettier has succeeded on recent WhatsApp commits. Latest PR CI is action-required with no jobs created, and the immediately preceding full CI run is still progressing. Exact-head CI remains outstanding. No provider is activated and no guest messages are sent.


### WhatsApp staff consent capture and outbound gating
- Added `/admin/whatsapp/consent`, which fetches and displays only the exact management-approved notice text/version. It records explicit opt-in with staff identity and rejects stale notice versions.
- Consent capture remains unavailable unless `WHATSAPP_CONSENT_NOTICE_APPROVED=true`, a valid version and exact notice text (20–2,000 characters) are configured. No default or generated notice is supplied.
- Outbound enablement, Integrations Hub readiness and protected dispatch now require the same approved notice text/version, in addition to the existing owner controls, provider connection, approved templates and worker secrets.
- WhatsApp notification dispatch is wired to the provider adapter only behind the deployment kill switch and database owner-control. It remains off by default.
- Meta delivery receipts are reconciled with the notification outbox, including the early-receipt race where Meta's callback arrives before the worker persists its provider message ID.
- Latest exact-head full CI remains outstanding. The previous full CI runner hit GitHub `action_required` without creating jobs; no production provider credentials, scheduler or live sends are configured.
