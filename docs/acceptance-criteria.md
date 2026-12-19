# Acceptance criteria

These criteria define observable behaviour. They are technology-independent unless a technical constraint is stated. They will become automated tests as implementation begins.

## Public website

### PUB-01: Published content only
- Given a visitor opens a public page, when the page loads, then only content with published status is displayed.
- Draft and archived content are not exposed through public routes or public data queries.
- Unverified hotel facts and placeholder media are not represented as real content.

### PUB-02: Responsive and accessible experience
- Public navigation and interactive controls work using touch, keyboard and screen readers.
- Layout remains usable on narrow Android screens without horizontal page overflow.
- Semantic HTML, heading order, labels, visible focus indicators and sufficient contrast support the WCAG 2.2 AA target.
- Date picker and lightbox are keyboard-accessible.
- Reduced-motion preferences are respected.

### PUB-03: Contact actions
- A phone or WhatsApp action is displayed only when an approved hotel-owned contact value is configured.
- Phone links use a valid international number format.
- Missing contact configuration does not produce a broken or fabricated link.

### SEO-01: Search and social metadata
- Public pages have unique, accurate titles and descriptions plus appropriate Open Graph metadata.
- Sitemap and robots rules are generated and checked.
- Hotel/LodgingBusiness structured data contains verified facts only.
- Admin pages and temporary preview/status URLs are excluded from search indexing as specified.

## Enquiries

### ENQ-01: Contact, dining and event enquiries
- Given valid required fields, when a visitor submits an enquiry, then the server validates it and creates one enquiry record with a non-sequential reference.
- The visitor receives an acknowledgement that the enquiry was received, not a promise that a service, table or event is confirmed.
- Invalid input is rejected with field-level guidance and creates no enquiry.
- Duplicate retries with the same idempotency key do not create duplicate enquiries.
- Staff can locate and process the enquiry through an authorized inbox.
- If the notification provider is unavailable, the enquiry remains saved and the delivery failure is visible to authorized staff.

## Accommodation request flow

### RES-01: Valid request submission
- Given valid required fields, when a guest submits a request, then the server validates the payload and creates one pending request.
- The request receives a non-sequential public reference.
- The guest sees “Request received” and an explanation that the request is not a confirmed booking.
- The request stores a quote snapshot or an explicit no-quote state; it does not silently invent a price.

### RES-02: Invalid request submission
- Given missing, malformed or out-of-range input, when the guest submits, then the request is rejected with field-level guidance.
- No reservation is created.
- Internal stack traces and database errors are not exposed.

### RES-03: Duplicate submission protection
- Given the same idempotency key and equivalent submission, when the request is retried, then the system does not create a duplicate request.
- A retry returns a safe result associated with the original request.

### RES-04: Inventory is not silently held
- In Phase 1, a pending request does not lock a physical room unless the explicit inventory-blocking setting is enabled through an approved decision.
- Guest-facing wording never implies that submitting a request reserves a room.

### RES-05: Guest status access
- A guest status link uses a high-entropy token stored only as a hash.
- The link is rate-limited, expires according to configured policy and is excluded from search indexing.
- It displays only the minimum information needed to communicate that request's status.

### RES-06: Request lifecycle states
- A newly submitted request is shown as **Request received** and then **Under review** while staff are reviewing it.
- Only an authorized staff action can move a request to **Confirmed**, **Declined** or **Cancelled**.
- A cancellation request from a guest does not itself change the saved status; staff must record the outcome.
- Status changes are recorded in the reservation event history and audit trail.
- No cancellation fee, refund or deadline is implied unless management approves a policy.

## Staff request processing

### ADM-01: Authentication and authorization
- Unauthenticated visitors cannot access admin pages or admin data.
- Each staff action is authorized on the server, not merely hidden in the UI.
- A role attempting a forbidden action is denied even when calling the endpoint directly.

### ADM-02: Availability recheck
- Before confirming a request and assigning a physical room, the server checks current availability within the same safe database operation.
- If the room is no longer available, confirmation is rejected and staff are asked to choose an alternative.
- Concurrent confirmation attempts cannot create overlapping confirmed or held allocations for the same room.

### ADM-03: Audit trail
- Every staff status change records actor, action, affected entity and timestamp.
- Reservation event history is append-only.
- Sensitive values are not copied into general application logs.

### ADM-04: Notification reliability
- Guest and staff notifications are queued separately from the reservation transaction.
- A notification failure does not undo a valid reservation status change.
- Failed notifications are visible to authorized staff and can be retried without duplicate state changes.

## Content administration

### CMS-01: Draft and publish
- Draft content is not publicly visible.
- Only an authorized role can publish or unpublish content.
- Publishing records approver, approval time and content version.

### CMS-02: Placeholder launch gate
- The production launch check fails if published content contains `DEV_PLACEHOLDER`, seed data or placeholder media.
- The launch readiness view identifies the affected items and their approval status.

## Reliability, privacy and performance

### REL-01: Weak connectivity
- If a save fails due to connectivity, the interface shows a failure/retry state and does not claim the save succeeded.
- Where safe, the user's entered form values remain available for retry.
- Duplicate mutations are prevented through idempotency controls.
- Public pages use lightweight fallbacks: static map artwork with an external maps link, and configured telephone/WhatsApp links instead of requiring heavy embeds.
- The experience degrades gracefully on constrained browsers and connections.

### PRIV-01: Data minimization and lifecycle
- Phase 1 does not collect identity-document numbers or payment-card details.
- Public pages and analytics events do not expose guest personal information.
- Guest data access is restricted by role and purpose.
- Before launch, an approved privacy notice, consent approach, retention/anonymisation schedule and owner-led data export/delete workflow are documented.

### PERF-01: Public performance budgets
- On the agreed slow-4G and mid-range-Android test profile, public-page LCP is below 2.5 seconds, CLS below 0.1 and INP below 200 milliseconds.
- Initial public JavaScript is below 150 KB gzipped.
- Mobile hero imagery is below 150 KB.
- Performance is measured and recorded in the release evidence; an unmeasured target is not marked passed.

## Test evidence required

A criterion is not complete merely because the interface appears to work. Evidence must include the relevant unit, database, end-to-end, accessibility, performance or security test. Record test names and results in the pull request and `docs/PROGRESS.md`.
