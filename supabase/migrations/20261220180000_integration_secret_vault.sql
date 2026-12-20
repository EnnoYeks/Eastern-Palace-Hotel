-- Encrypted provider secret envelopes. Plaintext credentials never enter
-- PostgreSQL; the application encrypts bundles before writing ciphertext here.

create table public.integration_secrets (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  provider_key text not null
    check (provider_key in ('email', 'whatsapp', 'google_calendar')),
  ciphertext_base64 text not null
    check (ciphertext_base64 ~ '^[A-Za-z0-9+/]+={0,2}$'),
  iv_base64 text not null
    check (iv_base64 ~ '^[A-Za-z0-9+/]{16}$'),
  auth_tag_base64 text not null
    check (auth_tag_base64 ~ '^[A-Za-z0-9+/]{22}==$'),
  key_version smallint not null check (key_version = 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (property_id, provider_key)
);
create index integration_secrets_property_idx
  on public.integration_secrets(property_id);

alter table public.integration_secrets enable row level security;
revoke all on public.integration_secrets from anon, authenticated;
grant all on public.integration_secrets to service_role;
