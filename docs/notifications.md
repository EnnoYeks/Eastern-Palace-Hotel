# Notification outbox and delivery foundation

## Scope

The database captures notification-worthy reservation events and new enquiries in the same transaction as the originating business change. The outbox is durable and provider-neutral. No provider credentials, vendor accounts, schedules, or guest messages are enabled.

## Event capture

- Reservation lifecycle events are captured from `reservation_events`.
- New enquiries create an internal staff-alert event.
- Outbox rows are unique by property, source type, and source record, making trigger replays idempotent.
- Payloads contain internal record references and event classification only. Guest names, email addresses, phone numbers, and message bodies are not copied into queue payloads.
- Delivery rows are created for relevant channels when guest contact references exist.

## Delivery lifecycle

`queued → processing → delivered`

Transient failures use `retry`; exhausted or permanent failures use `dead`; policy decisions can mark a delivery `suppressed`.

- PostgreSQL claim RPCs use row locks with `SKIP LOCKED` and issue unique lease tokens. The claim function requires a non-empty, unique allowlist of enabled channels and filters rows inside the database query; disabled channels are neither leased nor modified.
- A two-minute lease recovers work after a crashed worker. A stale worker cannot complete a later worker's lease.
- Attempts are capped at eight. Retry delay uses exponential backoff with jitter, capped at six hours per attempt and within the database's 24-hour scheduling boundary.
- Provider message IDs and normalized safe error codes are stored, never credentials, raw provider errors or message bodies.
- `src/lib/notifications/worker.ts` provides the provider-neutral batch orchestration. It clamps batch size, claims only channels with explicitly registered adapters, catches provider exceptions, schedules retries, marks exhausted attempts dead and treats lease completion failures as recoverable.
- The worker is deliberately not wired to a scheduler or provider yet. With an empty adapter registry it returns without claiming any rows. This keeps email, WhatsApp and staff deliveries queued until their individual adapters, consent rules and operational approvals are implemented.

## Security and operations

- Outbox and delivery tables have RLS enabled and no browser-role grants or policies.
- Claim and completion RPCs are executable only by the server-side `service_role`.
- Trigger functions are security-invoker functions with an empty search path. No SECURITY DEFINER privilege escalation is introduced.
- The internal reservation database remains authoritative. Queue or provider failure never reverses a reservation decision.
- Provider adapters must resolve recipient details server-side from `recipient_ref`, verify consent and template eligibility, and avoid logging guest data.
- The worker engine is merged, but there is still no concrete database store, scheduler or provider adapter. A future store must pass the enabled-channel allowlist to the channel-scoped claim RPC. Scheduled execution, provider adapters, opt-in/opt-out enforcement, templates, admin integration controls and delivery-status UI remain gated follow-up work.
