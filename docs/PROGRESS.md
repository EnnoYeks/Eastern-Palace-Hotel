# Project progress

Last updated: 2026-12-20

## Current status

**Current stage:** Stage 4 — reservation request experience, staff reservation workflow, staff sign-in/MFA, notification outbox, provider-neutral delivery foundation and the owner/manager Integrations Hub are merged. PR #29 is merged. The provider-neutral connection registry and append-only integration audit foundation are merged in PR #30. The live registry-backed Integrations Hub and recent audit view are merged in PR #31. Recent-MFA-protected disable/disconnect workflows are merged in PR #32. The encrypted provider secret vault foundation is merged in PR #33. The opt-in Google Calendar projection queue is merged in PR #34. The gated Google Calendar OAuth connection flow is merged in PR #36. The disabled-by-default Google Calendar sync worker is merged in PR #37. Explicit owner/manager calendar sync controls are merged in PR #38. WhatsApp Business inbound webhook verification, private inbox persistence, fresh-MFA-gated Meta account connection, signed delivery-status reconciliation and inbound STOP opt-out handling are being implemented on `feat/whatsapp-business-platform`.

The project remains a no-cost development prototype using synthetic data only. Stage 0 management approvals remain open. No hotel operational facts, production services, provider credentials, real guest data, paid plans or domain purchases are authorised.

| Area                                                     | Status                | Evidence / next step                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Documentation baseline                                   | MERGED                | PRs #1–#4 merged.                                                                                                                                                                                                                                                                                                    |
| Stage 0 exit gate                                        | NOT PASSED            | Hotel management approvals and production readiness items remain open.                                                                                                                                                                                                                                               |
| Stage 1 application foundation                           | MERGED                | PRs #5–#6 merged.                                                                                                                                                                                                                                                                                                    |
| Stage 2 design system                                    | MERGED                | PRs #7–#9 merged. Automated CI passed; manual accessibility, visual and real-device performance checks remain open.                                                                                                                                                                                                  |
| Stage 3 public website                                   | MERGED                | PR #10 merged. Hotel facts remain placeholders pending management verification.                                                                                                                                                                                                                                      |
| Stage 4 database contract and schema                     | MERGED                | PRs #11, #13–#15 merged; RLS, allocation constraints and pgTAP coverage included.                                                                                                                                                                                                                                    |
| Stage 4 deterministic pricing                            | MERGED                | PR #12 merged. No hotel rates, taxes, service charges or currency policy are activated or assumed.                                                                                                                                                                                                                   |
| Stage 4 guest request backend                            | MERGED                | PR #16 merged. Atomic manual request flow, Turnstile, idempotency, rate limiting and private status tokens. No room assignment or inventory hold.                                                                                                                                                                    |
| Stage 4 guest request experience                         | MERGED                | PR #18 merged; full CI passed on exact final head. Form remains disabled until guest privacy approval and required configuration exist.                                                                                                                                                                              |
| Stage 4 staff reservation workflow                       | MERGED                | PR #20 merged; owner/manager AAL2, property-scoped authorization, atomic decisions and conflict-safe allocation.                                                                                                                                                                                                     |
| Stage 4 staff console                                    | MERGED                | PR #21 merged; staff sign-in, HttpOnly sessions, MFA and responsive reservation inbox. Full CI passed.                                                                                                                                                                                                               |
| External integrations architecture                       | MERGED                | PR #22 merged; provider-neutral calendar, email, WhatsApp, outbox, consent and security contracts.                                                                                                                                                                                                                   |
| Notification outbox                                      | MERGED                | PR #24 merged; transactional event capture, durable delivery records, leases and bounded retries.                                                                                                                                                                                                                    |
| Provider-neutral worker                                  | MERGED                | PR #25 merged; safe adapter allowlisting, bounded retry and lease handling.                                                                                                                                                                                                                                          |
| Channel-scoped notification claims                       | MERGED                | PR #26 merged; database filters claims by explicit channel allowlist.                                                                                                                                                                                                                                                |
| Database notification store and protected dispatch route | MERGED                | PR #28 merged as `3e1385dea0a265231117601ce82f839599c55df7`. Full CI passed on exact head `d8a04b2e2f59e7c5fe5e4cad9f197ea6174b0d36`, including local Supabase/pgTAP, format, lint, typecheck, unit tests, Playwright and production build. Adapter registry remains empty and dispatch remains disabled by default. |
| Admin Integrations Hub                                   | MERGED                | PR #29 merged after all 16 CI stages passed on exact final head. Owner/manager-only read-only status page for email, WhatsApp Business and Google Calendar. No providers are connected or active.                                                                                                                    |
| Integration registry and audit foundation                | MERGED                | PR #30 merged after all 99 pgTAP assertions and the full 16-stage CI workflow passed. Property-scoped provider metadata and append-only audit history; no secrets stored.                                                                                                                                            |
| Live Integrations Hub registry view                      | MERGED                | PR #31 merged after full CI passed. Reads property-scoped provider state and recent safe audit events server-side.                                                                                                                                                                                                   |
| Integration disable/disconnect guardrails                | MERGED                | PR #32 merged after full 16-stage CI passed. Fresh TOTP assurance, owner/manager-only audited disable/disconnect RPC and conditional management controls. Connect/enable remain unavailable.                                                                                                                         |
| Encrypted provider secret vault                          | MERGED                | PR #33 merged after full CI passed. AES-256-GCM envelope encryption, property/provider-bound authenticated context, service-role-only ciphertext table and crypto tests. No key or provider credentials provisioned.                                                                                                 |
| Google Calendar projection queue                         | MERGED                | PR #34 merged after full CI passed, including 137 database assertions. Confirmed-only queue, disabled-by-default sync, lease-based claims and privacy-minimised event payload.                                                                                                                                       |
| Google Calendar OAuth connection                         | MERGED                | PR #36; PKCE, state cookies, fresh TOTP at start/callback, encrypted refresh-token persistence, atomic audit and disconnect cleanup. No OAuth app or credentials provisioned.                                                                                                                                            |
| Google Calendar sync management                         | MERGED                | PR #38; owner/manager fresh-MFA enable/pause controls, audited and gated on worker readiness. Sync remains disabled until approved credentials and scheduler are provisioned. |
| WhatsApp inbound webhook and inbox foundation             | IN IMPLEMENTATION     | Feature branch `feat/whatsapp-business-platform`; Meta SHA-256 signature verification, subscription challenge, phone-number binding, bounded payload parsing, idempotent private message persistence, default-off webhook flag, owner/manager fresh-MFA account connection, Meta phone identity verification, AES-256-GCM token envelope storage, audit event and connection-form tests. Outbound delivery, approved-template registry, explicit opt-in capture and staff inbox UI remain outstanding. Inbound STOP keywords now revoke consent, and signed sent/delivered/read/failed receipts update the private message ledger. No Meta account or credentials are provisioned. |
| Accessibility                                            | PARTIALLY IMPLEMENTED | Semantic structure, labels, focus styles and reduced-motion support exist. Automated axe/WCAG and manual assistive-technology checks remain outstanding.                                                                                                                                                             |
| Performance                                              | NOT YET AUDITED       | Real-device and throttled-network measurements remain outstanding.                                                                                                                                                                                                                                                   |
| SEO                                                      | PARTIALLY IMPLEMENTED | Base/page metadata and noindex boundaries exist. Sitemap, robots and structured data remain future work.                                                                                                                                                                                                             |
| Hosted Supabase / R2                                     | NOT PROVISIONED       | Synthetic local data only; no hosted services or credentials.                                                                                                                                                                                                                                                        |
| Hotel operational facts                                  | BLOCKED               | No management access. Unknowns remain clearly marked; do not publish assumptions.                                                                                                                                                                                                                                    |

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
- WhatsApp requires opt-in/opt-out, approved templates, signed webhook verification and auditable staff handling.
- Calendar is a projection only. The hotel database remains the reservation and inventory authority; pending requests are never exported as confirmed stays.
- No paid plan, domain, production service, vendor account, production credential or real guest data is authorised.
- Do not describe the prototype as production-ready or imply that it accepts live bookings.

## Next actions

1. Complete and verify the Admin Integrations Hub. Merge only after full CI passes on the exact PR head.
2. Add the secure provider connection registry, audit trail and recent-MFA-protected connection workflows without activating any provider.
3. Implement Google Calendar outbound projection and reconciliation after the connection control plane is ready. Keep calendar non-authoritative and privacy-minimised.
4. Implement email and WhatsApp adapters only after hotel approval, hotel-owned accounts, credentials, templates and consent rules are available.
5. Complete runtime role-isolation, concurrent-allocation, accessibility, visual and real-device performance audits.
6. Verify Cloudflare Worker compatibility before any deployment. Keep the Stage 0 management gate open.

## Pull request history

- PRs #1–#4: project baseline and readiness documentation — merged.
- PRs #5–#6: Stage 1 foundation and TypeScript CI corrections — merged.
- PRs #7–#9: Stage 2 design system and progress records — merged.
- PR #10: Stage 3 public hotel website — merged.
- PR #11: Stage 4 database contract documentation — merged.
- PR #12: deterministic pricing engine — merged.
- PR #13: core database schema and pgTAP checks — merged.
- PR #14: schema merge progress record — merged.
- PR #15: expanded database integrity tests — merged.
- PR #16: secure manual guest request backend — merged.
- PR #17: progress record — merged.
- PR #18: premium guest reservation request experience — merged; full CI passed.
- PR #19: guest experience merge record — merged.
- PR #20: secure staff reservation workflow — merged; full CI passed.
- PR #21: premium staff sign-in, MFA and reservation inbox — merged; full CI passed.
- PR #22: external integrations and notification architecture — merged.
- PR #23: staff console merge and next steps record — merged.
- PR #24: transactional notification outbox foundation — merged; full CI passed.
- PR #25: provider-neutral notification delivery worker — merged; full CI passed.
- PR #26: channel-scoped notification claims — merged; full CI passed.
- PR #27: initial worker database-store attempt — closed and superseded.
- PR #28: secure database notification store and protected provider-disabled dispatch endpoint — merged as `3e1385dea0a265231117601ce82f839599c55df7`; all 16 CI steps passed on exact final head.
- PR #29: premium owner/manager Admin Integrations Hub — merged; all 16 CI stages passed on exact final head.
- PR #30: provider connection registry and append-only integration audit foundation — merged; 99 pgTAP assertions and full CI passed.
- PR #31: live registry-backed Integrations Hub and recent audit feed — merged; full CI passed.
- PR #32: recent-MFA-protected provider disable/disconnect guardrails — merged; full CI passed.
- PR #33: encrypted provider secret vault foundation — merged; full CI passed; no key provisioned.
- PR #34: opt-in Google Calendar projection queue — merged; full CI passed.
- PR #36: gated Google Calendar OAuth connection — merged; full CI passed; no app credentials provisioned.
- PR #37: disabled-by-default Google Calendar sync worker — merged; full CI passed; no scheduler or credentials.
- PR #38: explicit owner/manager calendar sync enable/pause controls — merged; full CI passed; sync remains disabled until approved credentials and worker scheduling are provisioned.
- PR #39: WhatsApp Business Platform foundation — open draft on `feat/whatsapp-business-platform`; signed inbound webhook, private inbox persistence, default-off configuration, owner/manager fresh-MFA account connection, Meta phone identity verification, encrypted token storage and audit logging are implemented. Delivery-status reconciliation, STOP opt-out handling and an approval-gated staff consent-recording API are also implemented. The consent API requires an owner-approved notice version and remains disabled by default. Full CI passed on commit `62af95706979fbea2b86c36946adb7044221da73` (run `50666945388`): clean dependency install, local Supabase startup, database contract tests, format, lint, typecheck, unit tests, Playwright smoke tests and production build. Outbound approved-template messaging, a staff conversation inbox/reply UI and the approved consent-notice content remain outstanding.

The Integrations Hub distinguishes provider connection readiness from worker readiness. Calendar sync enable is shown only when the verified account, encrypted token envelope and disabled-by-default worker configuration are all ready; the committed state is read back from the database. WhatsApp webhook readiness is exposed separately and does not imply an active connection or outbound messaging.
