# Local development

This repository can be developed without connecting to a hosted hotel project.

## Requirements

- Node.js 22 or later.
- npm 10 or later.
- Docker-compatible container runtime only when starting the full local Supabase stack.
- At least 7 GB of available RAM is recommended by Supabase for the full local stack.

## Application

1. Copy `.env.example` to `.env.local`.
2. Leave all integration credentials blank unless an approved local service is configured.
3. Install dependencies with `npm ci`.
4. Start the application with `npm run dev`.

The homepage is a development prototype. It does not accept bookings or enquiries.

## Local Supabase

The committed `supabase/config.toml` configures a local stack only. It does not link to or create a hosted Supabase project.

- Validate configuration: `npm run supabase:config:validate`.
- Start local services: `npm run supabase:start`.
- Inspect local service URLs and keys: `npm run supabase:status`.
- Stop local services: `npm run supabase:stop`.

Supabase CLI commands target the local stack by default. Do not add `--remote`, link a hosted project, or run hosted migrations without explicit hotel-owner approval.

No database schema or seed data is introduced by this foundation. Add reviewed, timestamped migrations with RLS policies and tests when the database milestone begins.

## Quality checks

- `npm run format:check`
- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run test:e2e`
- `npm run build`

Sentry remains disabled until an approved project supplies the optional DSN environment variables. No Sentry account, hosted database, storage bucket, domain or paid service is created by this setup.
