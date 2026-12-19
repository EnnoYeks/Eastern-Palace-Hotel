# Requirements register

This register separates known system requirements from facts that cannot currently be confirmed because the developer does not have access to hotel management.

## Product capabilities

| ID | Requirement | Status |
|---|---|---|
| PUB-01 | Public pages for Home, About, Accommodation, Facilities, Restaurant, Events, Gallery, Contact and service/status information. | IN PROGRESS — route shells and navigation implemented; awaiting CI, accessibility and visual verification |
| PUB-02 | Responsive, keyboard-accessible public experience targeting WCAG 2.2 AA. | IN PROGRESS — shared responsive navigation and skip links implemented; full audit not run |
| PUB-03 | Contact actions appear only for approved hotel-owned contact details. | PLANNED |
| SEO-01 | Search and social metadata, sitemap, robots rules and structured data using verified facts only. | IN PROGRESS — unique page metadata and social defaults added; indexing intentionally disabled; sitemap and schema pending approved domain and facts |
| ENQ-01 | Public contact, event, dining and table enquiries. | PLANNED |
| RES-01 | Phase 1 manual accommodation request flow with request reference and quote snapshot. | PLANNED |
| RES-02 | Guest-facing wording must say “Request received”, never “Booked” before staff confirmation. | PLANNED |
| RES-03 | Staff review requests against live availability before confirming and assigning a physical room. | PLANNED |
| ADM-01 | Invite-only staff admin with role-based permissions and mandatory TOTP 2FA for owner and manager. | PLANNED |
| ADM-02 | Request inbox, enquiry inbox, content management, media library and basic availability view. | PLANNED |
| SEC-01 | Server-side authorization, default-deny RLS, rate limiting, CSRF protection and audit logs. | PLANNED |
| PRIV-01 | Data minimization, privacy notice and consent, retention/anonymisation schedule, and owner-led guest data export/delete workflow. | PLANNED |
| REL-01 | Weak-connectivity resilience, safe form draft retention, idempotent mutations and clear failure/retry states. | PLANNED |
| PERF-01 | Meet measured public-page performance budgets on slow 4G and mid-range Android devices. | PLANNED |
| QA-01 | Automated unit, database, end-to-end, accessibility and production-readiness checks. | PLANNED |

## Hotel facts requiring confirmation

All items below remain `DEV_PLACEHOLDER` until confirmed by an authorized hotel representative:

- Room types, room count, room features, amenities and accessibility details.
- Rates, currency display policy, taxes, service charges and meal plans.
- Restaurant menu, food descriptions, prices, dietary/allergen information and opening hours.
- Facilities, events, conference spaces and services.
- Check-in/check-out times, cancellation rules, deposit rules and other booking policies.
- Official phone numbers, hotel-owned WhatsApp Business number, email addresses and social links.
- GPS coordinates, directions and travel times.
- Photography, image usage rights and consent.
- Staff names, roles, publishing permissions and operational procedures.
- Complaint handling, maintenance commitments and service agreements.

## Open management questions

These questions must be answered before the corresponding functionality is finalized:

1. Which room categories and physical rooms exist, and who maintains room availability?
2. Do pending requests block inventory? If so, for how long?
3. Should availability-based bookings ever auto-confirm, or always require staff confirmation?
4. What resident, non-resident, corporate, NGO or government rates and meal plans are offered?
5. Which extras can guests request, such as pickup, extra bed or laundry?
6. Who owns the official WhatsApp Business number and the service accounts?
7. Who writes and approves public content and who has final launch approval?
8. What are the verified directions, GPS pin and nearby places?
9. How are complaints and guest feedback handled?
10. Who may publish content and change rates, taxes or policies?

## Evidence and approval

Record the source, date, approver and affected requirement whenever a hotel fact is confirmed. Do not turn assumptions into public content. Any material change to scope or architecture must be recorded in a decision record.
