# Stage 0 exit checklist

This checklist defines the evidence required before application scaffolding begins. A checked item means the evidence exists and has been reviewed; it does not mean the application feature has been implemented.

## Product and scope

- [x] Project purpose, target users and first-release scope are documented against the master project brief.
- [x] Phase 1 manual accommodation-request flow is documented consistently across requirements, journeys and ADR 0002.
- [x] Guest-facing request states are documented: received/pending review, under review, confirmed, declined and cancelled. Cancellation remains a request for staff handling, not an automatic refund or inventory action.
- [x] Deferred features are explicitly listed so they do not leak into Milestone 1.

## Requirements and evidence

- [x] Every Phase 1 requirement in the register has a matching acceptance criterion and planned verification method.
- [x] Guest and staff journeys cover normal paths, validation failures, unavailable contact/notification services, room unavailability and recovery.
- [x] Unresolved hotel-operational questions are recorded for management confirmation; none are silently assumed.
- [ ] Public hotel facts have a source, verification date and approver before publication. No operational facts are currently approved for publication.
- [x] Privacy, security, accessibility, performance and weak-connectivity requirements are mapped to acceptance criteria and planned verification in `docs/requirements-traceability.md`.

## Operational readiness

- [ ] Required staff roles and permissions are documented and approved. Roles are proposed, but management approval is outstanding.
- [ ] Hotel ownership of domain, hosting, database, storage, email and messaging accounts is agreed.
- [ ] Content approval and launch approval responsibilities are identified and approved.
- [ ] Data retention, guest-data access and incident-handling procedures have an owner.

## Engineering readiness

- [x] Repository baseline PR #1 was reviewed and merged by the repository owner (merge commit `1660818035332c0a4a9dff0bfc5a2a2420c6e0d0`).
- [x] Stage 0 documentation review PR #2 was reviewed and merged (merge commit `1713c8872dee35830be397a69ca8b3e2f0426f93`).
- [ ] Architecture and service choices are checked against current official documentation before implementation. Initial checks cover Next.js, Supabase RLS and pricing/limits, and Cloudflare R2. Vercel plan/hosting, Uganda-to-region latency, required Postgres extension availability and remaining implementation details still need review.
- [ ] Environment separation, secret handling, migrations, backups and CI expectations are documented.
- [x] Database-level reservation overlap protection and server-side authorization have explicit planned test coverage in the acceptance criteria.

## Exit decision

Stage 0 may close only when the project owner accepts the documented scope and remaining assumptions are either resolved or explicitly approved as blockers for later stages.

**Current decision: NOT READY TO EXIT.** Requirements traceability is complete at the documentation level, but hotel approvals, operational ownership and remaining technical-readiness decisions remain open. Application scaffolding has not started.
