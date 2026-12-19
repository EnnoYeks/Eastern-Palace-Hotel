# ADR 0002: Phase 1 reservation request flow

- **Status:** Accepted as the implementation baseline; operational settings remain open
- **Date:** 2026-12-19
- **Decision owner:** Project owner

## Context

The developer does not currently have access to hotel management or verified operational availability data. An instant booking system would therefore risk promising inventory that cannot be reliably maintained.

## Decision

Phase 1 uses a manual accommodation request flow. Guests submit a request; staff review availability and explicitly confirm or decline it. The guest-facing acknowledgement is “Request received”, not “Booked”.

Pending requests do not block physical room inventory by default. Any change to this behaviour requires a separate management decision before implementation.

## Consequences

- The first release can provide a useful enquiry/request workflow without claiming live booking capability.
- Staff need a basic way to inspect current room availability before confirming a request.
- Database constraints must still prevent overlapping confirmed or held room allocations.
- Availability-based holds and instant booking remain later milestone work and must not be enabled by assumption.
- Public copy must clearly distinguish a request from a confirmed reservation.
