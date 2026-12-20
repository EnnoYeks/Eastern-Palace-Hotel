# ADR 0006: External integrations and notification architecture

- **Status:** Accepted for staged implementation; external accounts and live delivery remain unconfigured.
- **Date:** 2026-12-20
- **Decision owners:** Project architecture; hotel management approval required for vendor accounts, credentials, guest communications and any spend.

## Context

The hotel needs to work with the tools staff already use without making its website, reservation workflow or database dependent on a third-party provider. The Master Project Brief establishes the modular-monolith architecture, hotel-owned vendor accounts, manual Path 2 reservations in Milestone 1, and a later internal availability calendar. The project now also intends to support external calendar tools and a broader communications channel.

## Decision

Build a property-scoped Integrations Hub backed by provider adapters and a transactional notification outbox. Integrations are independently configurable and disabled until the hotel authorizes the relevant account, permissions, credentials and operational use.

### Systems and authority

- **Supabase/PostgreSQL remains the source of truth** for reservations, room allocations, room blocks, guest preferences and audit history.
- The hotel's internal reservation calendar is the operational view of that database. Google Calendar and Microsoft Outlook are external projections for staff convenience, not inventory authorities.
- Calendar synchronization must never create availability, confirm a reservation, assign a room or override a database conflict decision.
- The first calendar connector is outbound synchronization of staff-approved/confirmed reservations and operational events to a hotel-owned Google Calendar. Microsoft 365/Outlook follows the same adapter contract. iCalendar export is a low-dependency interoperability option.
- Pending guest requests are not exported as confirmed stays. If management later wants pending-request reminders, they must be visibly labelled as tentative and must not block inventory.
- Importing OTA/channel-manager iCal feeds is a later, separately approved capability. Imported events must enter a reviewable room-block/conflict workflow; they must not silently create confirmed hotel reservations.

### Notification delivery

- Reservation and enquiry transactions write durable outbox records in the same database transaction as the business change.
- Background delivery workers process outbox records through provider adapters for email, WhatsApp Business Platform and, where appropriate, staff notifications.
- Delivery is asynchronous, idempotent and retryable with bounded exponential backoff. Provider failure must not roll back a reservation decision.
- Track provider message/event IDs, attempt count, status, timestamps and safe error codes. Never log access tokens, message bodies containing unnecessary guest data, or secrets.
- Staff can see delivery status and retry eligible failures from the admin workspace. Retries must not duplicate guest messages.
- WhatsApp sending requires approved Meta setup, the hotel-controlled business number, appropriate guest opt-in, approved templates when required, and management authorization. Until then, keep click-to-chat links as the manual fallback.
- Email provider, sending domain and mailbox ownership remain subject to the existing management setup decision.

### Security and privacy

- Vendor accounts must be registered and owned by the hotel, with at least two hotel-controlled administrators. Developer access is delegated and revocable.
- Use OAuth with least-privilege scopes where supported. Store refresh tokens and provider secrets server-side, encrypted at rest, never in browser storage or source control.
- Scope each connection to a property and an authorized staff principal. Require owner/manager authorization and recent MFA for connecting, disconnecting or changing a provider.
- Validate webhook signatures, timestamps and replay protection; make webhook processing idempotent.
- Minimize calendar event details. Default event titles should avoid guest names and sensitive booking data; include only the minimum operational details staff need.
- Respect guest communication preferences and channel opt-in/opt-out. Do not send marketing messages through transactional notification paths.
- Disconnecting a provider stops future delivery and revokes/deletes stored credentials where supported. Preserve the hotel's own reservation and audit records.

### Failure and operational behavior

- Calendar and messaging providers are optional integrations. Their outage must not make reservation creation or staff decisions unavailable.
- Display connection health and last successful synchronization in the Integrations Hub.
- Use incremental sync where supported plus scheduled reconciliation to recover missed webhooks or transient failures.
- Detect duplicate and stale events using stable provider mappings and idempotency keys.
- Provide a clear manual fallback: internal admin inbox, email/phone/WhatsApp click-to-chat as configured, and printable operational reports.
- Do not enable Path 1 instant booking until management confirms the daily room-inventory update process and cross-channel double-booking controls described in the Master Brief.

## Staged delivery

1. **Foundation:** define provider-neutral event contracts, outbox schema, delivery status model, audit events and feature flags. Keep live providers disabled.
2. **Staff workspace:** add an Integrations Hub showing connection state, permissions, last sync, errors and safe disconnect/retry actions.
3. **Calendar:** implement Google Calendar outbound sync for confirmed reservations and approved staff events; add Outlook adapter and iCal export after the first connector is stable.
4. **Communications:** add WhatsApp Business inbound webhook processing, private conversation/message persistence, consent management, approved-template outbound adapter, delivery-status reconciliation and staff conversation tools. The first inbound webhook/inbox database foundation is in progress; all live processing remains disabled until Meta and hotel approvals are complete. Email remains on the provider-neutral adapter path.
5. **Later:** consider OTA/iCal inbound room blocks and payment-provider webhooks only after operational mapping and management approval.

## Consequences

- The hotel can adopt external tools incrementally without tying core reservation logic to one vendor.
- Notifications are durable and observable, and provider outages do not interrupt booking decisions.
- OAuth, token encryption, webhook verification, retries and reconciliation add implementation work; this is preferable to fragile direct calls inside reservation transactions.
- No integration is live or authorized merely because its adapter or dashboard exists. No paid plan, domain, production account, real guest data or vendor credential is provisioned by this decision.
