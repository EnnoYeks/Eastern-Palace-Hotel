# Database design — Stage 4

## Authority and status
This is the implementation contract derived from the Eastern Palace Hotel Master Architecture and Project Brief v2. It is a design specification, not evidence that a database has been provisioned or a migration applied. The Word document remains authoritative.

## Global conventions
- PostgreSQL 17; Supabase Auth is for invited staff only in Phase 1.
- Every hotel-owned row includes property_id from day one.
- UUID primary keys; timestamptz for audit/event timestamps.
- Stay dates use date and checkout-exclusive daterange [check_in, check_out), not timestamps.
- Money uses numeric(12,2) plus an explicit currency code. Pricing uses decimal-safe arithmetic, never floating point.
- Guest, reservation, payment and audit history must not be cascade-deleted during routine cleanup.
- No guest identity/passport numbers or card data in Phase 1.
- No real hotel data or production seed data. Any future seed fixtures must be synthetic and marked DEV_PLACEHOLDER.

## Core tables
| Table | Purpose | Required constraints / notes |
|---|---|---|
| properties | Property identity and timezone | timezone defaults to Africa/Kampala; currency policy remains unconfigured |
| profiles | Staff profile linked to auth.users | invite-only; no public self-registration |
| staff_roles | Property-scoped staff role | owner, manager, reception, content_editor; unique user/property assignment |
| property_settings | Operational flags | path1_enabled=false; pending_blocks_inventory=false |
| room_types, rooms | Guest categories and physical inventory | rooms are active or out_of_service; unique room code per property |
| amenities, room_type_amenities | Amenity catalogue and links | property scope and unique link pairs |
| rate_plans, rates | Rate and meal-plan hooks | resident, non_resident, corporate, NGO, government; room_only, bed_and_breakfast, half_board, full_board; inactive until approved |
| taxes_fees | Tax/service-charge configuration | inclusive/exclusive mode and effective dates; no invented active percentage |
| room_blocks | Physical room unavailability | date range, reason and staff actor; overlaps must be surfaced |
| guests | Minimum guest contact details | data minimization; no identity document fields |
| reservations | Request lifecycle, public reference and quote snapshot | non-sequential Crockford Base32 reference; constrained status |
| stay_allocations | Room/date allocations | checkout-exclusive daterange; only held/confirmed allocations require room_id |
| reservation_events | Append-only reservation history | actor, event, timestamp, safe metadata; no update/delete policies |
| idempotency_keys | Duplicate mutation prevention | unique property/operation/key; expiry |
| payments | Staff-recorded payment notes | label: Recorded by staff, not verified by the system; no payment processing |
| notifications_outbox | Deferred notification delivery | enqueue in transaction; send/retry outside booking transaction |
| enquiries | Contact, event, dining and table enquiries | constrained type/status; uploads default off |
| audit_logs | Sensitive-action audit trail | actor, action, entity, before/after JSON, timestamp; restricted access |

CMS tables from the brief (pages, page_revisions, navigation_items, media_assets, media_links, redirects, facilities, venues, event_packages, testimonials, offers, gallery_categories and opening_hours) belong to the content/admin milestone. They must share property scope, approval lifecycle and RLS discipline.

## Reservation behavior
### Phase 1 Path 2: manual request
1. Validate server-side with Zod, Turnstile, rate limiting and an idempotency key.
2. Create a pending request, immutable quote snapshot and non-sequential public reference.
3. Do not assign or lock a physical room by default.
4. Staff check live availability before accepting and assigning a room.
5. Guest states: Request received, Confirmed, Not available (alternatives offered), Cancelled, Expired and Completed. Never say Booked before confirmation.
6. Unattended reminders default to 48 hours, configurable by management. Expiry duration and guest wording remain approval dependencies.
7. Manual payment notes never verify funds or automatically confirm a reservation.

pending_blocks_inventory remains false until management approves whether pending requests block inventory and for how long. Path 1 remains disabled (path1_enabled=false) until staff maintain the availability calendar accurately for several weeks and management approves confirmation behavior.

### Path 1: deferred
When approved, the operation must execute atomically in PostgreSQL: expire stale holds, lock/select a candidate room, create a 10–15 minute held allocation, and rely on the exclusion constraint as the final concurrency guard.

## Guest reservation request implementation

The first Path 2 backend slice is implemented in the guest-request migration and Next.js route handlers:

- `POST /api/reservations/requests` validates dates, guest counts, contact details and room-category UUIDs with Zod, requires a same-origin request and a valid Cloudflare Turnstile result, and sends the mutation to one PostgreSQL transaction.
- The transaction checks that the requested room type is active and can accommodate the submitted guest count. It rejects past dates, stays longer than 365 nights, and any property configuration that enables pending-inventory blocking before that behavior is implemented.
- The transaction creates the guest, pending reservation, append-only event and idempotency response together. No physical room is assigned and no inventory is held.
- Idempotency keys are client-generated UUID v4 values; only their SHA-256 hashes and a keyed HMAC of the normalized request payload are stored for 24 hours. A retry with the same key and same payload returns the original response; reusing the key for different details is rejected.
- The database rate limiter allows five requests per keyed IP fingerprint per 15-minute window. Raw IP addresses are not persisted; expired fingerprints are opportunistically removed after one day.
- Guest status tokens are deterministically derived with HMAC from the property and idempotency key, so safe retries reproduce the same token. Only the SHA-256 token hash is stored. Keep `GUEST_REQUEST_SECRET` stable while guest status links are outstanding; rotate only as part of a planned invalidation window. The raw token is returned in a URL fragment, not a query string, and expires 24 hours after checkout in the property's Africa/Kampala timezone.
- `POST /api/reservations/status` accepts the token and returns only the public reference, status and stay dates. It does not return guest contact details.
- The server prefers a Supabase `sb_secret_*` key and sends it on the `apikey` header only; the legacy service-role JWT is supported as a migration fallback. Neither key is exposed to the browser.
- Until approved rates and currency are configured, the reservation stores a `pending_management_quote` snapshot and a null currency code. No price is displayed or inferred.

The endpoints remain disabled until `RESERVATION_PROPERTY_ID`, Supabase server credentials, Turnstile keys, `GUEST_REQUEST_SECRET` (at least 32 characters), and an active room type are configured. The guest-facing form, status-page UI, staff request inbox/actions, notifications, and expiry/reminder worker are not yet implemented. This backend slice is not a live booking service.

## Staff reservation inbox and decisions

The staff request workflow is server-mediated and property-scoped:

- Staff access tokens are verified against Supabase Auth before their subject is trusted. Membership is loaded from the server-only staff-role table, never from user-editable auth metadata.
- Owner and manager sessions must carry the verified `aal2` assurance claim. Reception may process requests at the configured staff assurance level; content editors have no reservation-inbox access.
- The inbox returns only the guest contact and reservation fields needed for reception work. Every query is constrained to the configured property and responses are non-cacheable.
- Room candidates are calculated against active rooms, room blocks and held/confirmed allocations for the exact requested stay. This is an advisory snapshot only; the final write always rechecks.
- Acceptance requires a physical room of the requested active category. The reservation status change, confirmed stay allocation, append-only event and audit log are committed in one PostgreSQL transaction.
- The exclusion constraint remains the final concurrent-allocation guard. A conflict returns a recoverable conflict response rather than confirming a second guest.
- Decline and alternative-offer actions move the request to `not_available`; the event history distinguishes `staff_declined` from `alternative_offered`. Alternative text is recorded for staff follow-up and is not represented as a guest notification.
- Staff mutations require an idempotency key bound to the normalized action payload. A repeated identical action returns its original result; key reuse with different details is rejected.
- The transaction independently checks that the actor has an owner, manager or reception role for the same property. The API also verifies the signed staff session and owner/manager MFA assurance.

The staff API is not a complete admin console. Staff sign-in/MFA enrollment UI, inbox presentation, guest notification delivery and operational expiry/reminder processing remain separate work. No hosted Supabase project or staff accounts are provisioned.

## Double-booking protection
Enable btree_gist. Enforce CHECK (status NOT IN ('held','confirmed') OR room_id IS NOT NULL) on stay_allocations. Add a GiST exclusion constraint on equal room_id and overlapping stay_range, limited to non-null rooms with status held or confirmed. Add property/date indexes and a concurrency test proving only one overlapping confirmation succeeds. Pending category-level requests do not participate unless management explicitly enables inventory blocking and a physical allocation is created.

Room blocks must be surfaced as conflicts. The simple read-only availability table and active/out_of_service toggle belong to Milestone 1; full calendar grid and date-range blocks belong to Milestone 2.

## Pricing contract
The pricing module is pure: no database or network calls. Inputs are validated rate/fee snapshots; outputs are deterministic immutable quote snapshots. Priority: specific date range, then season, then base rate. Support extra-guest supplements, inclusive/exclusive taxes, UGX whole-shilling rounding and explicit currency persistence. Do not activate rates, taxes, service charges or exchange policy until management/accounting confirms them.

## Authorization and RLS
- Enable RLS on every table in exposed schemas; default deny.
- No anon access to guest, reservation, allocation, payment, enquiry, staff or audit tables.
- Staff authorization is property-scoped and based on trusted staff-role records plus centralized server-side can(user, action, resource). Never authorize from user-editable user_metadata.
- Browser clients never write operational tables directly. Mutations pass through authenticated server handlers with Zod validation.
- Avoid broad authenticated policies. UPDATE requires SELECT policy plus USING and WITH CHECK.
- Reservation events and audit logs are append-only for application roles.
- Service-role credentials remain server-only; every service-role use is logged.
- Exposed views must use security_invoker=true on PostgreSQL 15+, or remain in a non-exposed schema with access revoked.
- Avoid SECURITY DEFINER. Any demonstrated exception needs a non-exposed schema, pinned search_path, caller check and explicit grant tests.
- Explicit grants are separate from RLS. Grant only the exact required privileges after review; newly created public tables are not automatically exposed by default on current Supabase projects.

## Guest status-link security
Use a high-entropy guest token and store only its hash. Resolve the token to a minimal status response and enforce expiry after checkout. The status page is noindex and exposes only the public reference, status and stay dates. Never place raw tokens in analytics, logs or audit payloads.

## Required database tests
- RLS default-deny for anon and cross-property access.
- Role matrix, including forbidden direct/tampered requests.
- Guest token hash verification, expiry and rate-limit boundaries.
- Checkout-exclusive ranges and same-day turnover.
- Overlapping held/confirmed allocations rejected; cancelled/expired allocations do not block.
- Pending requests do not block when the flag is false.
- Property isolation on every tenant-scoped table.
- Append-only reservation events and audit logs.
- Idempotent request creation under duplicate submissions.
- Quote snapshot immutability and pricing golden fixtures.
- Concurrent allocation race: exactly one overlapping confirmation succeeds.

## Migration and rollout
- Create each migration with Supabase CLI: supabase migration new <descriptive_name>. Do not invent or reuse a migration timestamp.
- Migrations are sequential and immutable; prefer additive changes.
- Run locally with synthetic fixtures, SQL/pgTAP tests and security/performance advisors before PR.
- Do not apply migrations to shared or production databases without explicit approval.
- No Eastern Palace Hotel Supabase project is connected. Do not reuse HSHS World or IntelGram projects.
- The repository has no package-lock.json; fix dependency reproducibility before claiming a clean install.
- Every migration PR documents rollback or forward-fix steps.

## Management dependencies
Pending-request inventory behavior and duration; tax/service-charge rates and inclusive/exclusive policy; display currency/exchange policy; actual inventory/rates/meal plans; request expiry and approved notifications; staff permissions for rates, room status, policies and taxes. Until confirmed, schema hooks remain neutral and disabled.

## Pricing engine implementation boundary

The first pure pricing module accepts explicit quote inputs and produces an immutable, versioned quote snapshot. It uses integer minor-unit arithmetic backed by JavaScript BigInt; UGX is rounded to whole shillings and other three-letter currency codes use two decimal places. It supports a nightly base rate, per-extra-guest nightly supplements, one inclusive percentage-tax input, and explicit exclusive fixed or percentage charges.

This module does not select hotel rates from the database, infer currency policy, or activate any tax or fee. Management/accounting must supply approved values before the booking UI can use them. The quote is not a booking confirmation. Golden tests cover basic totals, extra guests, inclusive tax extraction, exclusive charges, UGX rounding, invalid values and input immutability.
