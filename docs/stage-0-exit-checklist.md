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
- [x] Environment separation, secret handling, migration policy, backup expectations and CI gates are documented in `docs/technical-readiness.md`; actual service configuration and restore tests remain future work.
- [ ] Architecture and service choices are checked against current official documentation before implementation. Current documentation checks cover Next.js, Supabase regions/RLS/pausing/backups, Vercel function regions and Cloudflare R2 data location. Still open: measured Uganda-to-region latency, hotel-owner approval of a commercial hosting plan (Vercel Hobby is non-commercial; Pro is paid), actual-project enablement and migration test for `btree_gist`, vendor terms and hotel-owner approval of data location.
- [x] Database-level reservation overlap protection and server-side authorization have explicit planned test coverage in the acceptance criteria.

## Exit decision

Stage 0 may close only when the project owner accepts the documented scope and remaining assumptions are either resolved or explicitly approved as blockers for later stages.

**Current decision: NOT READY TO EXIT.** Requirements traceability and technical-readiness planning are documented, but hotel approvals, operational ownership, measured region selection and final vendor decisions remain open. Application scaffolding has not started.
