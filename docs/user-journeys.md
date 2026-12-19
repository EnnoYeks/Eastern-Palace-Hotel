# Guest and staff user journeys

**Status:** Draft baseline for discovery  
**Source:** Master Project Brief, 19 December 2026  
**Content integrity:** No hotel-specific operational facts are asserted here. Unknown details remain `DEV_PLACEHOLDER`.

## 1. Guest journey: discover the hotel

1. A visitor opens the public website on a phone or desktop.
2. The visitor can understand what the hotel offers from published, approved content.
3. The visitor navigates to accommodation, facilities, restaurant, events, gallery or contact information.
4. The visitor can use a phone or WhatsApp link where an approved hotel contact has been configured.
5. If a detail has not been verified and approved, it is not presented as a real hotel fact.

**System responsibilities**
- Render fast, accessible public pages.
- Show only published content.
- Avoid unsupported claims, fabricated reviews, invented prices and placeholder photography.
- Provide clear fallback contact actions when configured links are unavailable.

## 2. Guest journey: submit and track an accommodation request

1. The guest opens the accommodation request form.
2. The guest selects the dates and room category they are interested in.
3. The guest enters only the information needed to respond to the request.
4. The guest reviews the information and submits the form.
5. The server validates the input, applies anti-abuse controls and creates a pending request with a non-sequential reference.
6. The guest sees a clear acknowledgement: **Request received**. The page explains that this is not yet a confirmed booking.
7. While staff review it, the guest-facing status is **Under review**.
8. The guest may use a secure, limited-access status link to view only the information associated with that request.
9. Staff review availability and either confirm, decline with alternatives, or ask the guest to clarify details.
10. The guest receives the outcome through the configured notification channel. The status becomes **Confirmed** or **Declined** only after the corresponding staff action is saved.
11. If the guest no longer needs the request, they can ask the hotel to cancel it. The request becomes **Cancelled** only after an authorized staff action records the cancellation.

**Important boundaries**
- Submitting a request does not reserve a physical room.
- Phase 1 does not promise live availability or instant confirmation.
- The guest status page must reveal only information associated with that request.
- Cancellation is a request/status workflow; it does not imply an automatic refund or any unverified hotel policy.
- Do not request identity-document numbers or payment-card details in Phase 1.

## 3. Staff journey: review a request

1. An invited staff member signs in.
2. The system verifies the staff member's role and permissions.
3. Staff open the request inbox and inspect the request details.
4. Staff check the current room/availability information available to them.
5. Staff choose an allowed action: confirm, decline, propose alternatives, or record an approved cancellation.
6. The server revalidates permissions and current availability before applying the action.
7. The system records the action in the reservation event history and audit trail.
8. The guest notification is queued separately from the core database transaction.
9. If notification delivery fails, the failure is visible to authorized staff and can be retried safely.

**Important boundaries**
- Reception staff cannot change roles, taxes, global settings or other restricted resources.
- A staff-recorded payment note is not proof of verified payment.
- A request must never be marked confirmed if the selected room is no longer available.

## 4. Staff journey: manage public content

1. An authorized staff member opens the content area.
2. The staff member creates or edits a draft page or content item.
3. The system validates required fields and media references.
4. An authorized publisher reviews the content and publishes it.
5. The system records who approved and published the content and when.
6. The public site displays the published version after cache revalidation.

**Important boundaries**
- Draft content is never publicly visible.
- Unverified hotel facts remain placeholders and cannot pass the launch readiness gate.
- Publishing permissions are role-controlled and must be confirmed with management before final configuration.

## 5. Shared failure and recovery behaviours

- If a form submission fails, preserve entered values where safe and explain how to retry.
- If the connection is unavailable, never show a false success message.
- Prevent duplicate submissions with idempotency controls.
- Show clear loading, empty, error, saved and retry states.
- If a room is no longer available when staff attempt confirmation, reject the confirmation and ask staff to offer an alternative.
- If a configured email/notification provider is unavailable, retain the request outcome and expose a safe retry path to authorized staff.
- Avoid exposing internal errors, database details, secrets or another guest's information.
- Log security-relevant staff actions without placing sensitive guest details in ordinary logs.

## 6. Assumptions to validate later

These are implementation defaults, not claims about current hotel operations:

- Phase 1 accommodation flow is a manual request, not instant booking.
- Staff review requests using a basic availability view.
- Staff accounts are invitation-only.
- Guest notifications use email when an approved sending identity is configured; WhatsApp remains a click-to-chat contact option unless a later integration is approved.
- No guest account is required to submit an accommodation request.
- Cancellation is handled by staff; no refund, fee or deadline policy is assumed.
