# Project baseline

## Purpose

Build a mobile-first public website and operational platform for Eastern Palace Hotel in Bududa, Uganda. The platform is intended to support guest discovery, enquiries, accommodation requests, restaurant/dining enquiries and staff administration.

**Current status:** planning/documentation only. Application coding has not started.

## Architecture

The planned architecture is a modular monolith:

- Next.js App Router, React, strict TypeScript and Tailwind CSS.
- Supabase PostgreSQL, staff authentication and row-level security.
- Cloudflare R2 for media storage and delivery.
- Zod validation at application boundaries.
- PostgreSQL functions and transactions for critical reservation operations.
- Vitest, Playwright, pgTAP/SQL tests and accessibility checks.
- Transactional email and WhatsApp click-to-chat.

Framework versions, hosting/service regions, prices, limits and extension availability are **ASSUMPTIONS** until verified against current official documentation during Stage 1.

## Scope principles

- Build the first release for one hotel while retaining `property_id` foundations for possible future expansion.
- Avoid microservices and premature enterprise PMS features.
- Phase 1 uses manual reservation requests by default. A request is not a booking.
- Availability-based holds and the full calendar are later milestone work behind explicit decisions/feature flags.
- Never claim that a room, facility, menu item, price, policy or service exists without confirmation.
- Keep guest data minimal and apply the Uganda Data Protection and Privacy Act 2019 requirements with appropriate legal review.

## Core technical safeguards

- Confirmed and held room allocations must be protected against overlapping stays at the database level.
- Browser clients do not write directly to database tables; mutations go through validated and authorized server-side operations.
- Service-role credentials remain server-only.
- RLS is default-deny and tested.
- Uploaded images are allow-listed, re-encoded, stripped of EXIF/GPS metadata and stored with generated variants.
- Production launch must fail if published content contains `DEV_PLACEHOLDER`, seed data or placeholder media.
- Preview environments must not connect to production data.

## Project constraints

- Repository is public by owner decision. Do not commit secrets, personal guest data, private hotel documents or unapproved sensitive information.
- The first commit is documentation-only. After that, use feature branches and pull requests; do not push directly to `main`.
- Hotel-owned accounts and assets should remain under hotel ownership, with delegated developer access.
- Planning estimate: 10–14 weeks part-time, subject to discovery and approvals.
