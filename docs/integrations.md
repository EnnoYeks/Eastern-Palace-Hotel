# Integrations Hub

## Purpose

The private management Integrations Hub is the control plane for hotel-owned external services. It makes connection state, operational readiness and approval requirements visible without implying that a provider is connected.

The initial page is a read-only status surface. Connection, enable/disable, credential and retry controls must not appear as working controls until their secure server-side workflows are implemented and hotel management has approved the relevant provider. The provider-neutral registry and append-only audit schema are now in place; they store connection metadata only, never OAuth/API secrets.

## Current state

| Service | Current status | Activation requirements |
|---|---|---|
| Transactional email | Not connected | Hotel-owned provider and sender domain, approved templates, guest communication policy and server-side adapter. |
| WhatsApp Business Platform | Not connected | Hotel-owned Meta business and number, approved templates, opt-in/opt-out handling, server-side credentials and verified webhooks. |
| Google Calendar | Not connected | Hotel-owned Google account, approved OAuth app/scopes, encrypted token storage, privacy-minimised event projection and reconciliation. |

The notification outbox and provider-neutral worker are implemented. The worker has no registered adapters and no scheduler. Its dispatch endpoint is disabled by default. The integration registry starts empty and accepts only verified connection states; no email or WhatsApp message is sent, and no calendar connection is active.

## Access and security

- The API requires a verified staff session through the shared server-side staff authorization boundary.
- Only owner and manager roles can read integration status. Owner/manager access requires AAL2 through the existing staff authorization check.
- Status responses are non-cacheable and contain no credentials, tokens, guest records or provider account identifiers.
- The management status API reads provider connection metadata and recent audit events from the property-scoped registry. The UI never receives credentials or provider tokens.
- The initial page does not expose credential entry or activation controls.
- Provider secrets must remain server-side. OAuth tokens must be encrypted at rest, scoped to the minimum access needed, and revocable by hotel management.
- Connection changes must require owner/manager authorization with recent MFA, same-origin protection, explicit audit events and safe secret handling.
- No connection should be labelled active until a real provider handshake and health check have succeeded.
- The live dashboard displays only safe account labels, verification timestamps, normalized error codes and a bounded recent audit feed; it does not expose guest records or provider secrets.

## Provider-specific guardrails

### Email

Use transactional-only templates for reservation and enquiry workflows. Verify the sender domain and provider configuration before activation. Guest preferences and delivery policy must be checked before resolving recipients. Provider errors must be normalised before logging.

### WhatsApp Business Platform

Use a hotel-owned Meta business account and business phone number. Implement guest opt-in/opt-out, approved templates where required, signed webhook verification, replay protection and idempotent inbound processing. Staff replies must be permission-checked and auditable. Ordinary click-to-chat links remain a manual fallback and are not proof of API connectivity.

### Google Calendar

Calendar is a projection, never the inventory authority. Only staff-confirmed reservations and approved operational events may be projected. Pending requests must not appear as confirmed stays. Event details should be privacy-minimised and avoid guest names or sensitive information by default. Sync must be idempotent, retryable and reconcilable; provider outages must never block reservation operations.

Outlook and iCalendar remain future adapters following the same provider-neutral contract.

## Delivery sequence

1. Read-only status hub and role-gated API.
2. Provider connection registry, encrypted secret-vault foundation, audit trail and recent-MFA-protected management workflows.
3. Google Calendar outbound projection and reconciliation.
4. Email adapter and delivery-status/retry controls.
5. WhatsApp adapter, webhook inbox, consent management and staff conversation tools.
6. Outlook/iCalendar adapters and future channel integrations.

Each provider remains independently disabled until management approval, hotel-owned accounts and credentials, privacy/consent rules, and any costs have been explicitly authorised. No paid plan or production credential is assumed.

## Registry and audit foundation

- `integration_connections` stores one provider state per property, safe account labels/references, granted scopes, verification timestamps and normalized error codes.
- A provider cannot be marked `connected` without an actor, connection timestamp, successful verification timestamp and external account reference.
- `integration_audit_events` is append-only, property-scoped and size-bounded. It records safe action/outcome metadata, not tokens or message content.
- Both tables have RLS enabled and no browser-role grants or policies. Only the server service role can access them, after application authorization.
- The encrypted secret-vault foundation is implemented in PR #33. The projection queue is implemented in PR #34. No OAuth callback, provider handshake, calendar adapter or live provider is implemented. The encryption key remains unprovisioned, and no provider credentials are stored.

## Live management view

The Integrations Hub reads the property-scoped connection registry and the latest 12 audit events through a server-only service credential after owner/manager authorization. It displays safe connection state, optional account label, last verification time, normalized error code and recent activity. The browser never receives provider tokens, guest records or raw provider error payloads. Registry read failures return a no-store unavailable response rather than falling back to invented connection state.

## Management disable and disconnect

- Owner/manager disable and disconnect actions require a verified AAL2 session with a TOTP assurance timestamp no older than five minutes.
- The API also enforces same-origin requests and property-scoped staff authorization. The database RPC independently checks that the actor is an owner or manager for the target property.
- Disable preserves the provider account metadata but prevents its connection from being treated as active.
- Disconnect clears account identifiers, granted scopes and connection metadata, and writes an append-only audit event in the same database transaction.
- Browser roles cannot execute the management RPC directly. The application server invokes it only after verifying the staff session.
- Connect and re-enable remain unavailable until provider-specific handshakes and the encrypted credential vault are implemented. No provider is activated by these actions.

## Encrypted secret vault foundation

- `integration_secrets` stores only AES-256-GCM ciphertext, a 96-bit IV, a 128-bit authentication tag and a key version. Browser roles have no grants or RLS policies.
- `src/lib/integrations/secret-vault.ts` encrypts and decrypts provider bundles server-side. Associated authenticated data binds each ciphertext to its property, provider and key version, preventing cross-property/provider substitution.
- The key is supplied only through the server-only `INTEGRATION_ENCRYPTION_KEY` environment variable as canonical base64 for exactly 32 bytes. The example environment leaves it blank.
- The helper rejects malformed bundles, oversized values, invalid key material, altered ciphertext and context mismatches with generic errors. It never logs plaintext.
- No encryption key, provider credential, OAuth token or live provider connection has been provisioned. The vault is not yet wired to a provider callback or credential-management endpoint; those remain gated on owner approval and provider-specific workflows.

## Google Calendar projection queue

- `integration_connections.sync_enabled` is an explicit per-property opt-in and defaults to `false`.
- Only a committed `staff_confirmed` reservation event creates a projection queue item. Pending guest requests never enter this queue.
- The queue is idempotent per property/reservation/provider and uses bounded attempts, expiring leases, `SKIP LOCKED` claims and lease-token completion.
- Work is claimable only when the Google Calendar registry row is verified `connected` and `sync_enabled = true`. No connection is currently active, so no work can be claimed.
- The generated event is an all-day private event titled “Reserved stay”, using check-in and checkout-exclusive dates and the property's timezone. It excludes guest names, contact details, reservation references and room identifiers.
- A stable provider event ID is derived from the reservation UUID for idempotent provider upserts.
- PR #34 implements the database projection queue and privacy-minimised payload only. No Google OAuth flow, calendar API adapter, scheduler, webhook, provider credentials or external calendar call is active.
- The next implementation stage is a secure OAuth connection lifecycle with state/PKCE validation, minimum read/write calendar scope, encrypted token storage, token refresh/revocation and recent-MFA owner/manager authorization. It must remain disabled until management approves a hotel-owned Google account and configures credentials.
- A later worker will claim queue items only for a verified connected integration with `sync_enabled = true`, upsert the stable event ID, and complete with the lease token. It must handle token expiry, revoked consent, rate limits, provider outages and reconciliation without affecting reservations.
- The hotel database remains the sole reservation and inventory authority.
