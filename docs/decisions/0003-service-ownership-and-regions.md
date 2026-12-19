# ADR 0003: Service ownership, regions and environment strategy

- **Status:** Proposed; requires hotel owner approval
- **Date:** 2026-12-19
- **Decision owners:** Hotel owner for account ownership, budget and data-location approval; project engineering lead for technical validation

## Context

The project brief specifies Next.js, Supabase PostgreSQL/Auth/RLS and Cloudflare R2. The hotel is in Bududa, Uganda. Supabase project region is selected at creation and cannot be changed in place; moving later requires a new project and migration. Application compute should be placed near the database to avoid unnecessary cross-region round trips.

The developer does not currently have authority to create vendor resources on behalf of the hotel. Existing personal/developer Supabase projects and organizations must remain separate from hotel infrastructure.

## Proposed decisions

1. The hotel owns the GitHub organization/repository ownership decision, domain, hosting, Supabase organization, Cloudflare account, storage, email and messaging accounts. Developer access is delegated with least privilege.
2. Create a dedicated Supabase project named `eastern-palace-hotel` only inside a hotel-controlled Supabase organization after the hotel owner authorizes account ownership and budget.
3. Do not create the hotel's database in a developer's personal organization or reuse another product's project.
4. Do not select the database region from distance guesses alone. Shortlist:
   - `eu-central-1` (Frankfurt)
   - `ap-southeast-1` (Singapore)
   - `ap-south-1` (Mumbai)
5. Before project creation, compare measured connection latency from Uganda to available Supabase regions and the chosen hosting provider. Consider data protection, contractual terms, supportability and total cost alongside latency. The chosen Supabase region is effectively permanent; document the final choice before creation.
6. Configure server-side application functions in the same region as the selected Supabase database where the hosting provider supports it. Static public content should use the provider's global CDN.
7. For R2, use a bucket dedicated to this hotel. Cloudflare's automatic location is a reasonable default when creation occurs from the expected operating region; if a location hint is used, treat it as best-effort, not a residency guarantee. Confirm data-location requirements before creating the bucket.
8. Keep development, preview and production credentials separate. No secrets, service-role keys, database passwords or access tokens belong in this public repository.
9. Use reviewed database migrations as the only schema-change path. Keep backups and restoration tests in the operational runbook; a free-tier project must not be treated as having automatic backups or guaranteed uptime.

## Consequences

- A hotel-controlled organization and billing decision are prerequisites for creating the production Supabase project.
- A temporary development project may be created only after the hotel owner explicitly approves the account and cost arrangement. It must not contain real guest data.
- The region decision must be made before creating the database because region migration later requires a new project.
- Hosting region configuration is set only after the database region is selected.
- Account ownership and data location must be documented for the hotel's privacy and vendor-management records.

## Official references

- Supabase regions: https://supabase.com/docs/guides/platform/regions
- Supabase data residency FAQ: https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq
- Supabase backups: https://supabase.com/docs/guides/platform/backups
- Supabase production checklist: https://supabase.com/docs/guides/deployment/going-into-prod
- Vercel function regions: https://vercel.com/docs/functions/configuring-functions/region
- Cloudflare R2 data location: https://developers.cloudflare.com/r2/reference/data-location/

This ADR remains proposed until the hotel owner approves account ownership, budget and data-location decisions.
