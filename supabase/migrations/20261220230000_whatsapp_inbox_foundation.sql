-- WhatsApp Business Platform inbound inbox foundation.
-- Message bodies are stored only in the private, service-role-only inbox.
-- No outbound message adapter or guest-facing automation is enabled here.

create table public.whatsapp_conversations (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  wa_id text not null check (wa_id ~ '^[0-9]{7,20}$'),
  phone_number_id text not null check (phone_number_id ~ '^[A-Za-z0-9_-]{1,200}$'),
  profile_name text check (profile_name is null or length(profile_name) <= 120),
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (property_id, wa_id),
  unique (property_id, id)
);
create index whatsapp_conversations_property_activity_idx
  on public.whatsapp_conversations(property_id, last_message_at desc nulls last);

create table public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null,
  conversation_id uuid not null,
  provider_message_id text not null check (length(provider_message_id) between 1 and 200),
  direction text not null default 'inbound' check (direction in ('inbound', 'outbound')),
  message_type text not null check (message_type in ('text', 'image', 'audio', 'video', 'document', 'location', 'interactive', 'unknown')),
  body text check (body is null or length(body) <= 4096),
  provider_timestamp timestamptz not null,
  delivery_status text not null default 'received' check (delivery_status in ('received', 'sent', 'delivered', 'read', 'failed')),
  created_at timestamptz not null default now(),
  foreign key (property_id, conversation_id)
    references public.whatsapp_conversations(property_id, id) on delete restrict,
  unique (property_id, provider_message_id)
);
create index whatsapp_messages_conversation_created_idx
  on public.whatsapp_messages(property_id, conversation_id, provider_timestamp desc);

create table public.whatsapp_contact_preferences (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  wa_id text not null check (wa_id ~ '^[0-9]{7,20}$'),
  opted_in boolean not null default false,
  consent_source text check (consent_source is null or consent_source in ('website_form', 'staff_recorded', 'whatsapp_keyword')),
  consent_text_version text,
  captured_at timestamptz,
  opted_out_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (property_id, wa_id),
  check (
    (opted_in = false)
    or (captured_at is not null and consent_source is not null)
  )
);

create table public.whatsapp_webhook_receipts (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  provider_message_id text not null,
  received_at timestamptz not null default now(),
  unique (property_id, provider_message_id)
);

alter table public.whatsapp_conversations enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.whatsapp_contact_preferences enable row level security;
alter table public.whatsapp_webhook_receipts enable row level security;
revoke all on public.whatsapp_conversations, public.whatsapp_messages,
  public.whatsapp_contact_preferences, public.whatsapp_webhook_receipts
  from anon, authenticated;
grant all on public.whatsapp_conversations, public.whatsapp_messages,
  public.whatsapp_contact_preferences, public.whatsapp_webhook_receipts
  to service_role;

create or replace function public.ingest_whatsapp_message(
  p_property_id uuid,
  p_provider_message_id text,
  p_wa_id text,
  p_phone_number_id text,
  p_profile_name text,
  p_message_type text,
  p_body text,
  p_provider_timestamp timestamptz
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_conversation_id uuid;
  v_inserted_id uuid;
begin
  if p_property_id is null
    or p_provider_message_id is null
    or length(p_provider_message_id) < 1
    or length(p_provider_message_id) > 200
    or p_wa_id is null
    or p_wa_id !~ '^[0-9]{7,20}$'
    or p_phone_number_id is null
    or p_phone_number_id !~ '^[A-Za-z0-9_-]{1,200}$'
    or p_message_type is null
    or p_message_type not in ('text', 'image', 'audio', 'video', 'document', 'location', 'interactive', 'unknown')
    or (p_body is not null and length(p_body) > 4096)
    or p_provider_timestamp is null
    or p_provider_timestamp > now() + interval '10 minutes'
    or p_provider_timestamp < now() - interval '90 days'
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  insert into public.whatsapp_webhook_receipts(property_id, provider_message_id)
  values (p_property_id, p_provider_message_id)
  on conflict (property_id, provider_message_id) do nothing
  returning id into v_inserted_id;

  if v_inserted_id is null then
    return jsonb_build_object('status', 'duplicate');
  end if;

  insert into public.whatsapp_conversations (
    property_id, wa_id, phone_number_id, profile_name, last_message_at, updated_at
  ) values (
    p_property_id, p_wa_id, p_phone_number_id,
    nullif(left(coalesce(p_profile_name, ''), 120), ''),
    p_provider_timestamp, now()
  )
  on conflict (property_id, wa_id) do update
    set phone_number_id = excluded.phone_number_id,
        profile_name = coalesce(excluded.profile_name, whatsapp_conversations.profile_name),
        last_message_at = greatest(whatsapp_conversations.last_message_at, excluded.last_message_at),
        updated_at = now()
  returning id into v_conversation_id;

  insert into public.whatsapp_messages (
    property_id, conversation_id, provider_message_id, direction,
    message_type, body, provider_timestamp
  ) values (
    p_property_id, v_conversation_id, p_provider_message_id, 'inbound',
    p_message_type, p_body, p_provider_timestamp
  );

  return jsonb_build_object('status', 'stored');
exception when others then
  -- The transaction rolls back the receipt as well, allowing Meta's retry.
  raise;
end;
$$;

revoke all on function public.ingest_whatsapp_message(uuid, text, text, text, text, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.ingest_whatsapp_message(uuid, text, text, text, text, text, text, timestamptz)
  to service_role;
