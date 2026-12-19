# ADR 0005: Stage 4 database and reservation boundaries

- Status: Accepted for development design
- Date: 2026-12-20
- Source: Eastern Palace Hotel Master Architecture and Project Brief v2, sections D, E, G, I–L, Q and R

## Context
Stage 4 establishes the property-scoped PostgreSQL model, reservation lifecycle, pricing contract, authorization boundaries and database test strategy. Management decisions remain open and no Eastern Palace Hotel Supabase project is provisioned.

## Decisions
1. Use PostgreSQL 17 and Supabase Auth for invited staff only in Phase 1.
2. Include property_id on all hotel-owned records; multi-property administration is not in scope.
3. Use date and checkout-exclusive daterange values for stays.
4. Keep Path 2 manual request as the launch default. Pending requests do not allocate a physical room unless management explicitly enables pending_blocks_inventory.
5. Keep Path 1 disabled until staff calendar discipline and management approval.
6. Enforce no overlapping held/confirmed room allocations with a PostgreSQL GiST exclusion constraint.
7. Store immutable quote snapshots and explicit currency codes; do not invent active rates, taxes, service charges or exchange policy.
8. Keep guest access tokens hashed and operational data inaccessible to anonymous Data API roles.
9. Browser mutations pass through authenticated server handlers with Zod validation and centralized authorization; RLS is default-deny defense in depth.
10. No hosted database, production data, paid service or shared-data migration is authorized by this decision.

## Consequences
- First migration must include safe disabled feature flags and property-scoped tables.
- Tax and currency calculations cannot be finalized until management/accounting decisions are supplied.
- Local Supabase CLI generation and SQL/pgTAP verification are required before the schema can be called implemented and tested.
- Any change to pending-request inventory behavior or Path 1 confirmation requires a separate management decision/ADR.