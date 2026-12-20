-- Provider-neutral integration registry and append-only audit trail.
-- This stores connection metadata only. OAuth/API secrets belong in a later
-- encrypted server-side vault and are never written to these tables.

create table public.integration_connections (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  provider_key text not null
    check (provider_key in ('email', 'whatsapp', 'google_calendar')),
  status text not null default 'not_connected'
    check (status in ('not_connected', 'pending', 'connected', 'disabled', 'error')),
  account_label text check (account_label is null or length(account_label) <= 120),
  external_account_ref text
    check (external_account_ref is null or length(external_account_ref) <= 200),
  granted_scopes text[] not null default '{}',
  connected_by uuid references auth.users(id) on delete restrict,
  connected_at timestamptz,
  last_verified_at timestamptz,
  last_error_code text
    check (last_error_code is null or last_error_code ~ '^[a-z0-9_.-]{1,80}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (property_id, provider_key),
  unique (property_id, id),
  check (
    status <> 'connected'
    or (
      connected_by is not null
      and connected_at is not null
      and last_verified_at is not null
      and external_account_ref is not null
    )
  ),
  check (
    status <> 'error' or last_error_code is not null
  )
);
create index integration_connections_property_status_idx
  on public.integration_connections(property_id, status);

create table public.integration_audit_events (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  actor_user_id uuid references auth.users(id) on delete restrict,
  provider_key text not null
    check (provider_key in ('email', 'whatsapp', 'google_calendar')),
  action text not null
    check (action in (
      'connection_started', 'connection_verified', 'connection_disabled',
      'connection_disconnected', 'connection_failed', 'settings_changed'
    )),
  outcome text not null check (outcome in ('success', 'denied', 'failed')),
  safe_error_code text
    check (safe_error_code is null or safe_error_code ~ '^[a-z0-9_.-]{1,80}$'),
  metadata jsonb not null default '{}'::jsonb
    check (
      jsonb_typeof(metadata) = 'object'
      and jsonb_object_length(metadata) <= 10
      and octet_length(metadata::text) <= 2048
    ),
  created_at timestamptz not null default now()
);
create index integration_audit_events_property_created_idx
  on public.integration_audit_events(property_id, created_at desc);
create index integration_audit_events_provider_created_idx
  on public.integration_audit_events(property_id, provider_key, created_at desc);

create trigger integration_audit_events_append_only
before update or delete on public.integration_audit_events
for each row execute function public.reject_append_only_mutation();

alter table public.integration_connections enable row level security;
alter table public.integration_audit_events enable row level security;

-- The application server uses its service credential only after verifying
-- staff identity, property membership, role and MFA assurance. Browser roles
-- receive no direct access to connection metadata or audit records.
revoke all on public.integration_connections, public.integration_audit_events
  from anon, authenticated;
grant all on public.integration_connections, public.integration_audit_events
  to service_role;
