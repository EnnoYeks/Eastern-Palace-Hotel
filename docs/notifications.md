# Notification outbox and delivery foundation

## Scope

The database captures notification-worthy reservation events and new enquiries in the same transaction as the originating business change. This is a durable event record, not a live messaging integration. No provider credentials, vendor accounts, schedules, or guest messages are enabled by this change.

## Event capture

- Reservation lifecycle events are captured from `reservation_events`.
- New enquiries create an internal staff-alert event.
- Outbox rows are unique by property, source type, and source record, making trigger replays idempotent.
- Payloads contain internal record references and event classification only. Guest names, email addresses, phone numbers, and message bodies are not copied into queue payloads.
- Delivery rows are created for the channels relevant to the event and available guest contact references. A missing email or phone simply means that channel is not queued.

## Delivery lifecycle

`queued → processing → delivered`

Transient failures use `retry`; exhausted or permanent failures use `dead`; a future provider/consent policy can mark a delivery `suppressed`.

- Workers claim a bounded batch using PostgreSQL row locks with `SKIP LOCKED`.
- Every claim receives a unique lease token. A worker must present that token to finish a delivery, preventing a stale worker from overwriting a later claim.
- A two-minute lease permits recovery after a crashed worker. Exhausted leases are closed as dead instead of remaining stuck.
- Attempts are capped at eight. Retry scheduling is supplied by the worker and constrained to the next 24 hours; provider adapters will apply bounded exponential backoff with jitter.
- Provider message IDs and normalized error codes are stored, not credentials or message bodies.
- Provider delivery is not implemented or enabled in this foundation. The worker functions are service-role-only.

## Security and operations

- Both tables have RLS enabled and no browser-role grants or policies.
- Claim and completion RPCs are executable only by the server-side `service_role`.
- Trigger functions are security-invoker functions with an empty search path. They execute as the transaction's caller; no SECURITY DEFINER privilege escalation is introduced.
- The internal reservation database remains authoritative. A queue failure must never reverse a reservation decision.
- The next layer is the server-side delivery worker and staff-facing delivery status. Provider adapters, opt-in/opt-out enforcement, templates, integrations UI and scheduled execution remain separate gated work.
