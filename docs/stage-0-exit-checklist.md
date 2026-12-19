# Stage 0 exit checklist

This checklist defines the evidence required before application scaffolding begins. A checked item means the evidence exists and has been reviewed; it does not mean the application feature has been implemented.

## Product and scope

- [ ] Project purpose, target users and first-release scope agree with the master project brief.
- [ ] Phase 1 manual accommodation-request flow is documented consistently across requirements, journeys and ADR 0002.
- [ ] Guest-facing states distinguish received, under review, confirmed, declined and cancelled requests.
- [ ] Deferred features are explicitly listed so they do not leak into Milestone 1.

## Requirements and evidence

- [ ] Every Phase 1 requirement has an identifier, acceptance criteria and planned verification method.
- [ ] Guest and staff journeys cover normal paths, validation failures, unavailable services and recovery.
- [ ] Unresolved hotel-operational questions are assigned to management confirmation; none are silently assumed.
- [ ] Public hotel facts have a source, verification date and approver before publication.
- [ ] Privacy, security, accessibility, performance and weak-connectivity requirements are traceable.

## Operational readiness

- [ ] Required staff roles and permissions are documented and approved.
- [ ] Hotel ownership of domain, hosting, database, storage, email and messaging accounts is agreed.
- [ ] Content approval and launch approval responsibilities are identified.
- [ ] Data retention, guest-data access and incident-handling procedures have an owner.

## Engineering readiness

- [ ] Repository baseline PR is reviewed and merged by the repository owner.
- [ ] Architecture and service choices are checked against current official documentation before implementation.
- [ ] Environment separation, secret handling, migrations, backups and CI expectations are documented.
- [ ] Database-level reservation overlap protection and server-side authorization have explicit test plans.

## Exit decision

Stage 0 may close only when the project owner accepts the documented scope and remaining assumptions are either resolved or explicitly approved as blockers for later stages.

**Current decision:** NOT READY TO EXIT. Management-dependent facts and operational decisions remain unverified, and PR #1 has not been merged. Documentation can continue without inventing those facts.
