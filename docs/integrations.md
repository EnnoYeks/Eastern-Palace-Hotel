# Integrations Hub

## Purpose

The private management Integrations Hub is the control plane for hotel-owned external services. It makes connection state, operational readiness and approval requirements visible without implying that a provider is connected.

The initial page is a read-only status surface. Connection, enable/disable, credential and retry controls must not appear as working controls until their secure server-side workflows are implemented and hotel management has approved the relevant provider. The provider-neutral registry and append-only audit schema are now in place; they store connection metadata only, never OAuth/API secrets.

## Current state

| Service                    | Current status | Activation requirements                                                                                                                |
| -------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Transactional email        | Not connected  | Hotel-owned provider and sender domain, approved templates, guest communication policy and server-side adapter.                        |
| WhatsApp Business Platform | Not connected  | Hotel-owned Meta business and number, approved templates, opt-in/opt-out handling, server-side credentials and verified webhooks.      |
| Google Calendar            | Not connected  | Hotel-owned Google account, approved OAuth app/scopes, encrypted token storage, privacy-minimised event projection and reconciliation. |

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
- The encrypted secret-vault foundation is now implemented in PR #33. The Google Calendar OAuth flow is implemented but remains unavailable until the hotel-owned OAuth app and encryption key are explicitly configured. No OAuth client credentials, encryption key or provider account have been provisioned.

## Live management view

The Integrations Hub reads the property-scoped connection registry and the latest 12 audit events through a server-only service credential after owner/manager authorization. It displays safe connection state, optional account label, last verification time, normalized error code and recent activity. The browser never receives provider tokens, guest records or raw provider error payloads. Registry read failures return a no-store unavailable response rather than falling back to invented connection state.

## Management disable and disconnect

- Owner/manager disable and disconnect actions require a verified AAL2 session with a TOTP assurance timestamp no older than five minutes.
- The API also enforces same-origin requests and property-scoped staff authorization. The database RPC independently checks that the actor is an owner or manager for the target property.
- Disable preserves the provider account metadata but prevents its connection from being treated as active.
- Disconnect clears account identifiers, granted scopes and connection metadata, and writes an append-only audit event in the same database transaction.
- Browser roles cannot execute the management RPC directly. The application server invokes it only after verifying the staff session.
- Email and WhatsApp connect/re-enable remain unavailable. Google Calendar connection uses a separate PKCE OAuth handshake, and projection remains disabled even after account verification.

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
- No Google OAuth flow, calendar adapter, scheduler, webhook, provider credentials or external calendar call is active. The hotel database remains the sole reservation and inventory authority.

## Google Calendar OAuth connection

- The Google Calendar connection flow uses OAuth 2.0 authorization code with PKCE, a random one-time state value and short-lived HttpOnly/Secure/SameSite=Lax cookies scoped to the callback route.
- Both initiation and callback require a fresh five-minute TOTP assurance for an owner or manager. The redirect URI must match the configured site origin and exact callback path.
- Requested scopes are limited to `openid`, `email` and `calendar.events.owned`. The callback rejects unrequested scopes, requires an offline refresh token, verifies the Google account email and makes a Calendar API access check.
- The refresh token and granted scope are encrypted with AES-256-GCM and stored through the service-only database transaction. Plaintext tokens are never returned to the browser or written to logs.
- The completion transaction independently checks property-scoped owner/manager membership, stores the encrypted envelope, records the verified account and appends an audit event atomically.
- Disconnect deletes the encrypted secret envelope and clears account metadata. Disable preserves the encrypted credential but forces `sync_enabled = false`.
- Even after a successful OAuth connection, calendar projection remains disabled until a separate management decision enables it. No automatic reservation events are sent merely because OAuth succeeded.
- The OAuth app, client ID/secret, redirect registration and encryption key remain unconfigured. The connect action is hidden until all configuration checks pass.
  The OAuth callback accepts only the requested identity and `calendar.events.owned` scopes (including Google's equivalent userinfo email scope), rejects any unexpected scope, and refuses to save a connection unless Google returns a non-empty offline refresh token. A failed or incomplete handshake leaves the registry disconnected.

## Google Calendar sync worker

- The server-only worker claims only queue items whose property has a verified Google Calendar connection and `sync_enabled = true`.
- It loads the encrypted refresh-token envelope server-side, decrypts it with the property/provider-bound AES-GCM context, refreshes a short-lived access token and upserts the stable private event ID.
- Event upserts use the same deterministic ID for retries, updating an existing event or inserting it when absent. Events contain only the generic “Reserved stay” title, dates and property timezone.
- Retryable provider/network failures use bounded backoff and the queue's lease token. Expired or stale workers cannot overwrite newer work.
- Invalid refresh credentials, missing secret envelopes or permanent provider rejections mark the integration as needing attention, disable calendar projection and append a safe audit event.
- The internal dispatch endpoint is protected by a constant-time bearer secret and `CALENDAR_SYNC_WORKER_ENABLED=false` by default. No scheduler is installed.
- No OAuth client credentials, encryption key, worker secret, Google account, active connection or external calendar call has been provisioned. The queue cannot claim work while sync remains disabled.
  Calendar writes use the deterministic event ID with an update-first upsert; if the event is absent, the worker inserts it, and an insert race is resolved by updating that same ID. This keeps retries idempotent without copying guest details into the event.

## Calendar sync management

- A verified Google Calendar connection does not automatically enable projection. `sync_enabled` remains false after OAuth.
- Only an owner or manager with a fresh five-minute TOTP assurance can enable or pause calendar sync from the Integrations Hub.
- Enabling requires both a connected provider state and an encrypted refresh-token envelope. The database rechecks property-scoped role membership and records each change in the append-only audit log.
- The UI asks for explicit confirmation and explains that only staff-confirmed stays are projected. The event payload remains private and excludes guest and room identifiers.
- Pausing sync keeps the Google account connected but prevents new queue claims. Disabling the provider or disconnecting also forces sync off; disconnect additionally deletes the local encrypted credential envelope.
- The worker endpoint remains disabled by default and has no scheduler. Turning on the per-property sync switch alone does not activate the worker or provision provider access.

Calendar sync controls are exposed only when the verified Google Calendar account and worker configuration are both ready. The enable action requires a fresh owner/manager TOTP check, explicit browser confirmation, a connected registry row and an encrypted refresh-token envelope. The pause action stops queue claims without disconnecting the Google account. Both changes are audited.
The Integrations Hub reports Google OAuth readiness separately from calendar worker readiness. A connected account is not treated as sync-ready unless the worker's explicit enable flag, bearer secret, Supabase service credential, Google OAuth credentials and encryption key are all present. The UI never exposes an enable action based on a partial configuration.
The sync management API returns the committed `sync_enabled` state from the database transaction; the dashboard does not optimistically claim a change succeeded before the server confirms it.
