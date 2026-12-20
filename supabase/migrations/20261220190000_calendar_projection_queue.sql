-- Google Calendar outbound projection queue. Calendar is a projection only;
-- the reservation database remains authoritative. Projection is opt-in and
-- disabled by default for every property.

alter table public.integration_connections
  add column sync_enabled boolean not null default false;

create table public.calendar_sync_items (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  reservation_id uuid not null,
  provider_key text not null default 'google_calendar'
    check (provider_key = 'google_calendar'),
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'retry', 'synced', 'cancelled', 'dead')),
  attempts integer not null default 0 check (attempts between 0 and 8),
  max_attempts integer not null default 8 check (max_attempts between 1 and 8),
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  lock_token uuid,
  provider_event_id text
    check (provider_event_id is null or provider_event_id ~ '^[a-z0-9_-]{1,200}$'),
  last_error_code text
    check (last_error_code is null or last_error_code ~ '^[a-z0-9_.-]{1,80}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  synced_at timestamptz,
  unique (property_id, reservation_id, provider_key),
  foreign key (property_id, reservation_id)
    references public.reservations(property_id, id) on delete restrict,
  check (
    (status = 'processing' and locked_at is not null and lock_token is not null)
    or (status <> 'processing' and locked_at is null and lock_token is null)
  ),
  check ((status = 'synced') = (synced_at is not null))
);
create index calendar_sync_items_due_idx
  on public.calendar_sync_items(status, next_attempt_at)
  where status in ('queued', 'retry', 'processing');

alter table public.calendar_sync_items enable row level security;
revoke all on public.calendar_sync_items from anon, authenticated;
grant all on public.calendar_sync_items to service_role;

-- Queue only confirmed reservations. Pending requests never enter the
-- calendar projection queue, and the event payload is generated separately.
create or replace function public.capture_calendar_sync_item()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.event_type <> 'staff_confirmed' then
    return new;
  end if;

  insert into public.calendar_sync_items (
    property_id, reservation_id, provider_key
  ) values (
    new.property_id, new.reservation_id, 'google_calendar'
  )
  on conflict (property_id, reservation_id, provider_key) do nothing;

  return new;
end;
$$;

create trigger confirmed_reservation_calendar_projection
after insert on public.reservation_events
for each row execute function public.capture_calendar_sync_item();

-- Lease projection work only when a verified Google Calendar connection
-- exists and management has explicitly enabled sync for that property.
create or replace function public.claim_calendar_sync_items(
  p_limit integer default 20
)
returns setof public.calendar_sync_items
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_limit is null or p_limit < 1 or p_limit > 50 then
    raise exception 'p_limit must be between 1 and 50';
  end if;

  update public.calendar_sync_items si
    set status = 'dead',
        locked_at = null,
        lock_token = null,
        last_error_code = 'worker_lease_expired',
        updated_at = now()
    where si.status = 'processing'
      and si.locked_at < now() - interval '2 minutes'
      and si.attempts >= si.max_attempts
      and exists (
        select 1
        from public.integration_connections c
        where c.property_id = si.property_id
          and c.provider_key = 'google_calendar'
          and c.status = 'connected'
          and c.sync_enabled = true
      );

  return query
  with candidates as (
    select si.id
    from public.calendar_sync_items si
    join public.integration_connections c
      on c.property_id = si.property_id
     and c.provider_key = 'google_calendar'
     and c.status = 'connected'
     and c.sync_enabled = true
    where (
      (si.status in ('queued', 'retry') and si.next_attempt_at <= now())
      or (si.status = 'processing' and si.locked_at < now() - interval '2 minutes')
    )
      and si.attempts < si.max_attempts
    order by si.next_attempt_at, si.created_at
    for update of si skip locked
    limit p_limit
  )
  update public.calendar_sync_items si
    set status = 'processing',
        attempts = si.attempts + 1,
        locked_at = now(),
        lock_token = gen_random_uuid(),
        updated_at = now()
    from candidates c
    where si.id = c.id
    returning si.*;
end;
$$;

create or replace function public.finish_calendar_sync_item(
  p_item_id uuid,
  p_lock_token uuid,
  p_outcome text,
  p_provider_event_id text default null,
  p_error_code text default null,
  p_retry_at timestamptz default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item public.calendar_sync_items%rowtype;
  v_status text;
begin
  if p_item_id is null
    or p_lock_token is null
    or p_outcome is null
    or p_outcome not in ('synced', 'retry', 'cancelled', 'dead')
    or (p_provider_event_id is not null and (
      length(p_provider_event_id) > 200
      or p_provider_event_id !~ '^[a-z0-9_-]+'
      or p_provider_event_id ~ '[^a-z0-9_-]'
    ))
    or (p_error_code is not null and p_error_code !~ '^[a-z0-9_.-]{1,80}$')
    or (p_outcome = 'retry' and (
      p_retry_at is null
      or p_retry_at < now()
      or p_retry_at > now() + interval '24 hours'
    ))
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  select si.* into v_item
  from public.calendar_sync_items si
  where si.id = p_item_id
  for update;

  if not found
    or v_item.status <> 'processing'
    or v_item.lock_token is distinct from p_lock_token
  then
    return jsonb_build_object('error', 'lease_lost');
  end if;

  v_status := case
    when p_outcome = 'retry' and v_item.attempts >= v_item.max_attempts
      then 'dead'
    else p_outcome
  end;

  update public.calendar_sync_items
    set status = v_status,
        next_attempt_at = case when v_status = 'retry' then p_retry_at else next_attempt_at end,
        provider_event_id = case
          when v_status = 'synced' then p_provider_event_id
          else provider_event_id
        end,
        last_error_code = case
          when v_status in ('retry', 'dead') then p_error_code
          else null
        end,
        synced_at = case when v_status = 'synced' then now() else null end,
        locked_at = null,
        lock_token = null,
        updated_at = now()
    where id = p_item_id;

  return jsonb_build_object('status', v_status);
end;
$$;

-- Produce a privacy-minimised all-day event only for a confirmed stay and
-- a currently enabled calendar connection. No guest or room identifiers are
-- included in the returned provider payload.
create or replace function public.get_calendar_sync_payload(
  p_item_id uuid,
  p_lock_token uuid
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'id', 'eph' || replace(r.id::text, '-', ''),
    'summary', 'Reserved stay',
    'visibility', 'private',
    'transparency', 'opaque',
    'start', jsonb_build_object(
      'date', to_char(r.check_in, 'YYYY-MM-DD'),
      'timeZone', p.timezone
    ),
    'end', jsonb_build_object(
      'date', to_char(r.check_out, 'YYYY-MM-DD'),
      'timeZone', p.timezone
    )
  )
  from public.calendar_sync_items si
  join public.reservations r
    on r.property_id = si.property_id and r.id = si.reservation_id
  join public.properties p on p.id = si.property_id
  join public.integration_connections c
    on c.property_id = si.property_id
   and c.provider_key = 'google_calendar'
   and c.status = 'connected'
   and c.sync_enabled = true
  where si.id = p_item_id
    and si.lock_token = p_lock_token
    and si.status = 'processing'
    and r.status = 'confirmed'
  limit 1;
$$;

revoke all on function public.capture_calendar_sync_item()
  from public, anon, authenticated;
revoke all on function public.claim_calendar_sync_items(integer)
  from public, anon, authenticated;
revoke all on function public.finish_calendar_sync_item(uuid, uuid, text, text, text, timestamptz)
  from public, anon, authenticated;
revoke all on function public.get_calendar_sync_payload(uuid, uuid)
  from public, anon, authenticated;

grant execute on function public.claim_calendar_sync_items(integer) to service_role;
grant execute on function public.finish_calendar_sync_item(uuid, uuid, text, text, text, timestamptz)
  to service_role;
grant execute on function public.get_calendar_sync_payload(uuid, uuid)
  to service_role;
)
    or (p_outcome = 'synced' and p_provider_event_id is null)
    or (p_error_code is not null and p_error_code !~ '^[a-z0-9_.-]{1,80}$')
    or (p_outcome = 'retry' and (
      p_retry_at is null
      or p_retry_at < now()
      or p_retry_at > now() + interval '24 hours'
    ))
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  select si.* into v_item
  from public.calendar_sync_items si
  where si.id = p_item_id
  for update;

  if not found
    or v_item.status <> 'processing'
    or v_item.lock_token is distinct from p_lock_token
  then
    return jsonb_build_object('error', 'lease_lost');
  end if;

  v_status := case
    when p_outcome = 'retry' and v_item.attempts >= v_item.max_attempts
      then 'dead'
    else p_outcome
  end;

  update public.calendar_sync_items
    set status = v_status,
        next_attempt_at = case when v_status = 'retry' then p_retry_at else next_attempt_at end,
        provider_event_id = case
          when v_status = 'synced' then p_provider_event_id
          else provider_event_id
        end,
        last_error_code = case
          when v_status in ('retry', 'dead') then p_error_code
          else null
        end,
        synced_at = case when v_status = 'synced' then now() else null end,
        locked_at = null,
        lock_token = null,
        updated_at = now()
    where id = p_item_id;

  return jsonb_build_object('status', v_status);
end;
$$;

-- Produce a privacy-minimised all-day event only for a confirmed stay and
-- a currently enabled calendar connection. No guest or room identifiers are
-- included in the returned provider payload.
create or replace function public.get_calendar_sync_payload(
  p_item_id uuid,
  p_lock_token uuid
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'id', 'eph' || replace(r.id::text, '-', ''),
    'summary', 'Reserved stay',
    'visibility', 'private',
    'transparency', 'opaque',
    'start', jsonb_build_object(
      'date', to_char(r.check_in, 'YYYY-MM-DD'),
      'timeZone', p.timezone
    ),
    'end', jsonb_build_object(
      'date', to_char(r.check_out, 'YYYY-MM-DD'),
      'timeZone', p.timezone
    )
  )
  from public.calendar_sync_items si
  join public.reservations r
    on r.property_id = si.property_id and r.id = si.reservation_id
  join public.properties p on p.id = si.property_id
  join public.integration_connections c
    on c.property_id = si.property_id
   and c.provider_key = 'google_calendar'
   and c.status = 'connected'
   and c.sync_enabled = true
  where si.id = p_item_id
    and si.lock_token = p_lock_token
    and si.status = 'processing'
    and r.status = 'confirmed'
  limit 1;
$$;

revoke all on function public.capture_calendar_sync_item()
  from public, anon, authenticated;
revoke all on function public.claim_calendar_sync_items(integer)
  from public, anon, authenticated;
revoke all on function public.finish_calendar_sync_item(uuid, uuid, text, text, text, timestamptz)
  from public, anon, authenticated;
revoke all on function public.get_calendar_sync_payload(uuid, uuid)
  from public, anon, authenticated;

grant execute on function public.claim_calendar_sync_items(integer) to service_role;
grant execute on function public.finish_calendar_sync_item(uuid, uuid, text, text, text, timestamptz)
  to service_role;
grant execute on function public.get_calendar_sync_payload(uuid, uuid)
  to service_role;
