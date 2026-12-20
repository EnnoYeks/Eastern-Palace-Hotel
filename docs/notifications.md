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
- `src/lib/notifications/postgrest-store.ts` connects the worker contract to the service-only PostgREST claim/finish RPCs. It validates returned rows, enforces the channel allowlist again in application code, uses lease tokens for completion and avoids exposing database/provider response bodies.
- A protected internal POST endpoint exists at `/api/internal/notifications/dispatch`. It is disabled by default (`NOTIFICATION_WORKER_ENABLED=false`) and requires a 32+ character `NOTIFICATION_WORKER_SECRET` when enabled. The endpoint currently registers no adapters, so the engine returns an idle summary without claiming rows or contacting providers, even if the endpoint is manually enabled.
- No scheduler, provider adapter or external send is active. Email, WhatsApp and staff deliveries remain queued until their individual adapters, consent rules, templates and operational approvals are implemented.

## Security and operations

- Outbox and delivery tables have RLS enabled and no browser-role grants or policies.
- Claim and completion RPCs are executable only by the server-side `service_role`.
- Trigger functions are security-invoker functions with an empty search path. No SECURITY DEFINER privilege escalation is introduced.
- The internal reservation database remains authoritative. Queue or provider failure never reverses a reservation decision.
- Provider adapters must resolve recipient details server-side from `recipient_ref`, verify consent and template eligibility, and avoid logging guest data.
- The database store and protected, provider-disabled invocation route are implemented on the current feature branch. The route remains disabled by default and has an empty adapter registry, so it cannot claim or send deliveries. Scheduling, provider adapters, opt-in/opt-out enforcement, approved templates, admin integration controls and delivery-status UI remain gated follow-up work.
