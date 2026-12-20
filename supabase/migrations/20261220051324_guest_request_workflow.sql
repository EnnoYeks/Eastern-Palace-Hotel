-- Phase 1 Path 2: secure, manual guest reservation requests.
-- Pricing remains explicitly pending until management configures approved rates.
alter table public.reservations
  add column requested_room_type_id uuid,
  add column guest_status_token_hash text,
  add column guest_status_token_expires_at timestamptz,
  alter column currency_code drop not null;

alter table public.idempotency_keys
  add column request_hash text,
  add constraint idempotency_keys_request_hash_format
    check (request_hash is null or request_hash ~ '^[a-f0-9]{64}
  foreign key (property_id, requested_room_type_id)
  references public.room_types(property_id, id)
  on delete restrict;

create index reservations_guest_status_token_idx
  on public.reservations(guest_status_token_hash)
  where guest_status_token_hash is not null;

create table public.guest_request_rate_limits (
  property_id uuid not null references public.properties(id) on delete cascade,
  ip_hash text not null,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0 check (request_count >= 0),
  primary key (property_id, ip_hash)
);

alter table public.guest_request_rate_limits enable row level security;
revoke all on public.guest_request_rate_limits from anon, authenticated;

create or replace function public.create_guest_reservation_request(
  p_property_id uuid,
  p_room_type_id uuid,
  p_full_name text,
  p_email text,
  p_phone_e164 text,
  p_check_in date,
  p_check_out date,
  p_adults smallint,
  p_children smallint,
  p_guest_message text,
  p_public_reference text,
  p_idempotency_hash text,
  p_request_hash text,
  p_idempotency_expires_at timestamptz,
  p_guest_status_token_hash text,
  p_ip_hash text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_idempotency_id uuid;
  v_response jsonb;
  v_existing_request_hash text;
  v_reservation_id uuid;
  v_guest_id uuid;
  v_pending_blocks_inventory boolean := false;
  v_request_count integer;
  v_token_expires_at timestamptz;
begin
  if p_property_id is null or p_room_type_id is null
    or p_check_in is null or p_check_out is null
    or p_adults is null or p_children is null
    or p_check_in < (now() at time zone 'Africa/Kampala')::date
    or p_check_out <= p_check_in
    or p_check_out > p_check_in + 365
    or p_adults < 1 or p_adults > 30
    or p_children < 0 or p_children > 30
    or length(trim(p_full_name)) < 2
    or length(trim(p_full_name)) > 120
    or (nullif(trim(coalesce(p_email, '')), '') is null
        and nullif(trim(coalesce(p_phone_e164, '')), '') is null)
    or p_public_reference !~ '^EPH-[0-9A-HJKMNP-TV-Z]{16}$'
    or p_idempotency_hash !~ '^[a-f0-9]{64}    or p_guest_status_token_hash !~ '^[a-f0-9]{64}$'
    or p_ip_hash !~ '^[a-f0-9]{64}$'
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  -- Expired request fingerprints are opportunistically removed. Raw IPs are never stored.
  delete from public.guest_request_rate_limits
    where property_id = p_property_id
      and window_started_at <= now() - interval '1 day';

  -- Expired idempotency records may be safely removed and replaced.
  delete from public.idempotency_keys
    where property_id = p_property_id
      and expires_at <= now();

  insert into public.idempotency_keys (
    property_id, operation, key_hash, request_hash, expires_at
  ) values (
    p_property_id, 'guest_reservation_request',
    p_idempotency_hash, p_request_hash, p_idempotency_expires_at
  )
  on conflict (property_id, operation, key_hash) do nothing
  returning id into v_idempotency_id;

  if v_idempotency_id is null then
    select ik.response_body, ik.request_hash
      into v_response, v_existing_request_hash
      from public.idempotency_keys ik
      where ik.property_id = p_property_id
        and ik.operation = 'guest_reservation_request'
        and ik.key_hash = p_idempotency_hash
      for update;

    if v_existing_request_hash is distinct from p_request_hash then
      return jsonb_build_object('error', 'idempotency_key_reused');
    end if;

    if v_response is not null then
      return v_response;
    end if;

    return jsonb_build_object('error', 'request_in_progress');
  end if;

  select coalesce(ps.pending_blocks_inventory, false)
    into v_pending_blocks_inventory
    from public.property_settings ps
    where ps.property_id = p_property_id;

  if v_pending_blocks_inventory then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'inventory_blocking_not_supported');
  end if;

  if not exists (
    select 1 from public.room_types rt
    where rt.property_id = p_property_id
      and rt.id = p_room_type_id
      and rt.active = true
      and rt.max_guests >= (p_adults + p_children)
  ) then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'room_type_unavailable');
  end if;

  -- Only a keyed fingerprint is stored. Raw IP addresses are never persisted.
  insert into public.guest_request_rate_limits (
    property_id, ip_hash, window_started_at, request_count
  ) values (
    p_property_id, p_ip_hash, now(), 1
  )
  on conflict (property_id, ip_hash) do update
    set window_started_at = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then now()
          else public.guest_request_rate_limits.window_started_at
        end,
        request_count = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then 1
          else public.guest_request_rate_limits.request_count + 1
        end
  returning request_count into v_request_count;

  if v_request_count > 5 then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'rate_limited');
  end if;

  insert into public.guests (
    property_id, full_name, email, phone_e164
  ) values (
    p_property_id, trim(p_full_name),
    nullif(lower(trim(coalesce(p_email, ''))), ''),
    nullif(trim(coalesce(p_phone_e164, '')), '')
  )
  returning id into v_guest_id;

  v_token_expires_at :=
    (p_check_out::timestamp at time zone 'Africa/Kampala') + interval '1 day';

  insert into public.reservations (
    property_id, guest_id, requested_room_type_id, public_reference,
    status, check_in, check_out, adults, children,
    currency_code, quote_snapshot, quote_version, guest_message,
    guest_status_token_hash, guest_status_token_expires_at
  ) values (
    p_property_id, v_guest_id, p_room_type_id, p_public_reference,
    'pending', p_check_in, p_check_out, p_adults, p_children,
    null,
    jsonb_build_object(
      'status', 'pending_management_quote',
      'reason', 'approved_rates_and_currency_not_configured'
    ),
    'pending-management-quote',
    nullif(trim(coalesce(p_guest_message, '')), ''),
    p_guest_status_token_hash, v_token_expires_at
  )
  returning id into v_reservation_id;

  insert into public.reservation_events (
    property_id, reservation_id, event_type, metadata
  ) values (
    p_property_id, v_reservation_id, 'request_received',
    jsonb_build_object(
      'channel', 'website',
      'flow', 'manual_request',
      'quote_status', 'pending_management_quote'
    )
  );

  v_response := jsonb_build_object(
    'reference', p_public_reference,
    'status', 'pending',
    'checkIn', p_check_in,
    'checkOut', p_check_out,
    'quoteStatus', 'pending_management_quote'
  );

  update public.idempotency_keys
    set response_status = 201,
        response_body = v_response
    where id = v_idempotency_id;

  return v_response;
end;
$$;

revoke all on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, text, timestamptz, text, text
) from public, anon, authenticated;
grant execute on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, text, timestamptz, text, text
) to service_role;
);

alter table public.reservations
  add constraint reservations_requested_room_type_fk
  foreign key (property_id, requested_room_type_id)
  references public.room_types(property_id, id)
  on delete restrict;

create index reservations_guest_status_token_idx
  on public.reservations(guest_status_token_hash)
  where guest_status_token_hash is not null;

create table public.guest_request_rate_limits (
  property_id uuid not null references public.properties(id) on delete cascade,
  ip_hash text not null,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0 check (request_count >= 0),
  primary key (property_id, ip_hash)
);

alter table public.guest_request_rate_limits enable row level security;
revoke all on public.guest_request_rate_limits from anon, authenticated;

create or replace function public.create_guest_reservation_request(
  p_property_id uuid,
  p_room_type_id uuid,
  p_full_name text,
  p_email text,
  p_phone_e164 text,
  p_check_in date,
  p_check_out date,
  p_adults smallint,
  p_children smallint,
  p_guest_message text,
  p_public_reference text,
  p_idempotency_hash text,
  p_idempotency_expires_at timestamptz,
  p_guest_status_token_hash text,
  p_ip_hash text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_idempotency_id uuid;
  v_response jsonb;
  v_reservation_id uuid;
  v_guest_id uuid;
  v_pending_blocks_inventory boolean := false;
  v_request_count integer;
  v_token_expires_at timestamptz;
begin
  if p_check_out <= p_check_in
    or p_check_out > p_check_in + 365
    or p_adults < 1 or p_adults > 30
    or p_children < 0 or p_children > 30
    or length(trim(p_full_name)) < 2
    or length(trim(p_full_name)) > 120
    or (nullif(trim(coalesce(p_email, '')), '') is null
        and nullif(trim(coalesce(p_phone_e164, '')), '') is null)
    or p_public_reference !~ '^EPH-[0-9A-HJKMNP-TV-Z]{16}$'
    or p_idempotency_hash !~ '^[a-f0-9]{64}$'
    or p_guest_status_token_hash !~ '^[a-f0-9]{64}$'
    or p_ip_hash !~ '^[a-f0-9]{64}$'
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  -- Expired request fingerprints are opportunistically removed. Raw IPs are never stored.
  delete from public.guest_request_rate_limits
    where property_id = p_property_id
      and window_started_at <= now() - interval '1 day';

  -- Expired idempotency records may be safely removed and replaced.
  delete from public.idempotency_keys
    where property_id = p_property_id
      and expires_at <= now();

  insert into public.idempotency_keys (
    property_id, operation, key_hash, expires_at
  ) values (
    p_property_id, 'guest_reservation_request',
    p_idempotency_hash, p_idempotency_expires_at
  )
  on conflict (property_id, operation, key_hash) do nothing
  returning id into v_idempotency_id;

  if v_idempotency_id is null then
    select ik.response_body into v_response
      from public.idempotency_keys ik
      where ik.property_id = p_property_id
        and ik.operation = 'guest_reservation_request'
        and ik.key_hash = p_idempotency_hash
      for update;

    if v_response is not null then
      return v_response;
    end if;

    return jsonb_build_object('error', 'request_in_progress');
  end if;

  select coalesce(ps.pending_blocks_inventory, false)
    into v_pending_blocks_inventory
    from public.property_settings ps
    where ps.property_id = p_property_id;

  if v_pending_blocks_inventory then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'inventory_blocking_not_supported');
  end if;

  if not exists (
    select 1 from public.room_types rt
    where rt.property_id = p_property_id
      and rt.id = p_room_type_id
      and rt.active = true
      and rt.max_guests >= (p_adults + p_children)
  ) then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'room_type_unavailable');
  end if;

  -- Only a keyed fingerprint is stored. Raw IP addresses are never persisted.
  insert into public.guest_request_rate_limits (
    property_id, ip_hash, window_started_at, request_count
  ) values (
    p_property_id, p_ip_hash, now(), 1
  )
  on conflict (property_id, ip_hash) do update
    set window_started_at = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then now()
          else public.guest_request_rate_limits.window_started_at
        end,
        request_count = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then 1
          else public.guest_request_rate_limits.request_count + 1
        end
  returning request_count into v_request_count;

  if v_request_count > 5 then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'rate_limited');
  end if;

  insert into public.guests (
    property_id, full_name, email, phone_e164
  ) values (
    p_property_id, trim(p_full_name),
    nullif(lower(trim(coalesce(p_email, ''))), ''),
    nullif(trim(coalesce(p_phone_e164, '')), '')
  )
  returning id into v_guest_id;

  v_token_expires_at :=
    (p_check_out::timestamp at time zone 'Africa/Kampala') + interval '1 day';

  insert into public.reservations (
    property_id, guest_id, requested_room_type_id, public_reference,
    status, check_in, check_out, adults, children,
    currency_code, quote_snapshot, quote_version, guest_message,
    guest_status_token_hash, guest_status_token_expires_at
  ) values (
    p_property_id, v_guest_id, p_room_type_id, p_public_reference,
    'pending', p_check_in, p_check_out, p_adults, p_children,
    null,
    jsonb_build_object(
      'status', 'pending_management_quote',
      'reason', 'approved_rates_and_currency_not_configured'
    ),
    'pending-management-quote',
    nullif(trim(coalesce(p_guest_message, '')), ''),
    p_guest_status_token_hash, v_token_expires_at
  )
  returning id into v_reservation_id;

  insert into public.reservation_events (
    property_id, reservation_id, event_type, metadata
  ) values (
    p_property_id, v_reservation_id, 'request_received',
    jsonb_build_object(
      'channel', 'website',
      'flow', 'manual_request',
      'quote_status', 'pending_management_quote'
    )
  );

  v_response := jsonb_build_object(
    'reference', p_public_reference,
    'status', 'pending',
    'checkIn', p_check_in,
    'checkOut', p_check_out,
    'quoteStatus', 'pending_management_quote'
  );

  update public.idempotency_keys
    set response_status = 201,
        response_body = v_response
    where id = v_idempotency_id;

  return v_response;
end;
$$;

revoke all on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) from public, anon, authenticated;
grant execute on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) to service_role;

    or p_request_hash !~ '^[a-f0-9]{64}    or p_guest_status_token_hash !~ '^[a-f0-9]{64}$'
    or p_ip_hash !~ '^[a-f0-9]{64}$'
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  -- Expired request fingerprints are opportunistically removed. Raw IPs are never stored.
  delete from public.guest_request_rate_limits
    where property_id = p_property_id
      and window_started_at <= now() - interval '1 day';

  -- Expired idempotency records may be safely removed and replaced.
  delete from public.idempotency_keys
    where property_id = p_property_id
      and expires_at <= now();

  insert into public.idempotency_keys (
    property_id, operation, key_hash, expires_at
  ) values (
    p_property_id, 'guest_reservation_request',
    p_idempotency_hash, p_idempotency_expires_at
  )
  on conflict (property_id, operation, key_hash) do nothing
  returning id into v_idempotency_id;

  if v_idempotency_id is null then
    select ik.response_body into v_response
      from public.idempotency_keys ik
      where ik.property_id = p_property_id
        and ik.operation = 'guest_reservation_request'
        and ik.key_hash = p_idempotency_hash
      for update;

    if v_response is not null then
      return v_response;
    end if;

    return jsonb_build_object('error', 'request_in_progress');
  end if;

  select coalesce(ps.pending_blocks_inventory, false)
    into v_pending_blocks_inventory
    from public.property_settings ps
    where ps.property_id = p_property_id;

  if v_pending_blocks_inventory then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'inventory_blocking_not_supported');
  end if;

  if not exists (
    select 1 from public.room_types rt
    where rt.property_id = p_property_id
      and rt.id = p_room_type_id
      and rt.active = true
      and rt.max_guests >= (p_adults + p_children)
  ) then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'room_type_unavailable');
  end if;

  -- Only a keyed fingerprint is stored. Raw IP addresses are never persisted.
  insert into public.guest_request_rate_limits (
    property_id, ip_hash, window_started_at, request_count
  ) values (
    p_property_id, p_ip_hash, now(), 1
  )
  on conflict (property_id, ip_hash) do update
    set window_started_at = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then now()
          else public.guest_request_rate_limits.window_started_at
        end,
        request_count = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then 1
          else public.guest_request_rate_limits.request_count + 1
        end
  returning request_count into v_request_count;

  if v_request_count > 5 then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'rate_limited');
  end if;

  insert into public.guests (
    property_id, full_name, email, phone_e164
  ) values (
    p_property_id, trim(p_full_name),
    nullif(lower(trim(coalesce(p_email, ''))), ''),
    nullif(trim(coalesce(p_phone_e164, '')), '')
  )
  returning id into v_guest_id;

  v_token_expires_at :=
    (p_check_out::timestamp at time zone 'Africa/Kampala') + interval '1 day';

  insert into public.reservations (
    property_id, guest_id, requested_room_type_id, public_reference,
    status, check_in, check_out, adults, children,
    currency_code, quote_snapshot, quote_version, guest_message,
    guest_status_token_hash, guest_status_token_expires_at
  ) values (
    p_property_id, v_guest_id, p_room_type_id, p_public_reference,
    'pending', p_check_in, p_check_out, p_adults, p_children,
    null,
    jsonb_build_object(
      'status', 'pending_management_quote',
      'reason', 'approved_rates_and_currency_not_configured'
    ),
    'pending-management-quote',
    nullif(trim(coalesce(p_guest_message, '')), ''),
    p_guest_status_token_hash, v_token_expires_at
  )
  returning id into v_reservation_id;

  insert into public.reservation_events (
    property_id, reservation_id, event_type, metadata
  ) values (
    p_property_id, v_reservation_id, 'request_received',
    jsonb_build_object(
      'channel', 'website',
      'flow', 'manual_request',
      'quote_status', 'pending_management_quote'
    )
  );

  v_response := jsonb_build_object(
    'reference', p_public_reference,
    'status', 'pending',
    'checkIn', p_check_in,
    'checkOut', p_check_out,
    'quoteStatus', 'pending_management_quote'
  );

  update public.idempotency_keys
    set response_status = 201,
        response_body = v_response
    where id = v_idempotency_id;

  return v_response;
end;
$$;

revoke all on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) from public, anon, authenticated;
grant execute on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) to service_role;
);

alter table public.reservations
  add constraint reservations_requested_room_type_fk
  foreign key (property_id, requested_room_type_id)
  references public.room_types(property_id, id)
  on delete restrict;

create index reservations_guest_status_token_idx
  on public.reservations(guest_status_token_hash)
  where guest_status_token_hash is not null;

create table public.guest_request_rate_limits (
  property_id uuid not null references public.properties(id) on delete cascade,
  ip_hash text not null,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0 check (request_count >= 0),
  primary key (property_id, ip_hash)
);

alter table public.guest_request_rate_limits enable row level security;
revoke all on public.guest_request_rate_limits from anon, authenticated;

create or replace function public.create_guest_reservation_request(
  p_property_id uuid,
  p_room_type_id uuid,
  p_full_name text,
  p_email text,
  p_phone_e164 text,
  p_check_in date,
  p_check_out date,
  p_adults smallint,
  p_children smallint,
  p_guest_message text,
  p_public_reference text,
  p_idempotency_hash text,
  p_idempotency_expires_at timestamptz,
  p_guest_status_token_hash text,
  p_ip_hash text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_idempotency_id uuid;
  v_response jsonb;
  v_reservation_id uuid;
  v_guest_id uuid;
  v_pending_blocks_inventory boolean := false;
  v_request_count integer;
  v_token_expires_at timestamptz;
begin
  if p_check_out <= p_check_in
    or p_check_out > p_check_in + 365
    or p_adults < 1 or p_adults > 30
    or p_children < 0 or p_children > 30
    or length(trim(p_full_name)) < 2
    or length(trim(p_full_name)) > 120
    or (nullif(trim(coalesce(p_email, '')), '') is null
        and nullif(trim(coalesce(p_phone_e164, '')), '') is null)
    or p_public_reference !~ '^EPH-[0-9A-HJKMNP-TV-Z]{16}$'
    or p_idempotency_hash !~ '^[a-f0-9]{64}$'
    or p_guest_status_token_hash !~ '^[a-f0-9]{64}$'
    or p_ip_hash !~ '^[a-f0-9]{64}$'
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  -- Expired request fingerprints are opportunistically removed. Raw IPs are never stored.
  delete from public.guest_request_rate_limits
    where property_id = p_property_id
      and window_started_at <= now() - interval '1 day';

  -- Expired idempotency records may be safely removed and replaced.
  delete from public.idempotency_keys
    where property_id = p_property_id
      and expires_at <= now();

  insert into public.idempotency_keys (
    property_id, operation, key_hash, expires_at
  ) values (
    p_property_id, 'guest_reservation_request',
    p_idempotency_hash, p_idempotency_expires_at
  )
  on conflict (property_id, operation, key_hash) do nothing
  returning id into v_idempotency_id;

  if v_idempotency_id is null then
    select ik.response_body into v_response
      from public.idempotency_keys ik
      where ik.property_id = p_property_id
        and ik.operation = 'guest_reservation_request'
        and ik.key_hash = p_idempotency_hash
      for update;

    if v_response is not null then
      return v_response;
    end if;

    return jsonb_build_object('error', 'request_in_progress');
  end if;

  select coalesce(ps.pending_blocks_inventory, false)
    into v_pending_blocks_inventory
    from public.property_settings ps
    where ps.property_id = p_property_id;

  if v_pending_blocks_inventory then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'inventory_blocking_not_supported');
  end if;

  if not exists (
    select 1 from public.room_types rt
    where rt.property_id = p_property_id
      and rt.id = p_room_type_id
      and rt.active = true
      and rt.max_guests >= (p_adults + p_children)
  ) then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'room_type_unavailable');
  end if;

  -- Only a keyed fingerprint is stored. Raw IP addresses are never persisted.
  insert into public.guest_request_rate_limits (
    property_id, ip_hash, window_started_at, request_count
  ) values (
    p_property_id, p_ip_hash, now(), 1
  )
  on conflict (property_id, ip_hash) do update
    set window_started_at = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then now()
          else public.guest_request_rate_limits.window_started_at
        end,
        request_count = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then 1
          else public.guest_request_rate_limits.request_count + 1
        end
  returning request_count into v_request_count;

  if v_request_count > 5 then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'rate_limited');
  end if;

  insert into public.guests (
    property_id, full_name, email, phone_e164
  ) values (
    p_property_id, trim(p_full_name),
    nullif(lower(trim(coalesce(p_email, ''))), ''),
    nullif(trim(coalesce(p_phone_e164, '')), '')
  )
  returning id into v_guest_id;

  v_token_expires_at :=
    (p_check_out::timestamp at time zone 'Africa/Kampala') + interval '1 day';

  insert into public.reservations (
    property_id, guest_id, requested_room_type_id, public_reference,
    status, check_in, check_out, adults, children,
    currency_code, quote_snapshot, quote_version, guest_message,
    guest_status_token_hash, guest_status_token_expires_at
  ) values (
    p_property_id, v_guest_id, p_room_type_id, p_public_reference,
    'pending', p_check_in, p_check_out, p_adults, p_children,
    null,
    jsonb_build_object(
      'status', 'pending_management_quote',
      'reason', 'approved_rates_and_currency_not_configured'
    ),
    'pending-management-quote',
    nullif(trim(coalesce(p_guest_message, '')), ''),
    p_guest_status_token_hash, v_token_expires_at
  )
  returning id into v_reservation_id;

  insert into public.reservation_events (
    property_id, reservation_id, event_type, metadata
  ) values (
    p_property_id, v_reservation_id, 'request_received',
    jsonb_build_object(
      'channel', 'website',
      'flow', 'manual_request',
      'quote_status', 'pending_management_quote'
    )
  );

  v_response := jsonb_build_object(
    'reference', p_public_reference,
    'status', 'pending',
    'checkIn', p_check_in,
    'checkOut', p_check_out,
    'quoteStatus', 'pending_management_quote'
  );

  update public.idempotency_keys
    set response_status = 201,
        response_body = v_response
    where id = v_idempotency_id;

  return v_response;
end;
$$;

revoke all on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) from public, anon, authenticated;
grant execute on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) to service_role;

    or p_idempotency_expires_at <= now()
    or (p_email is not null and p_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+    or p_guest_status_token_hash !~ '^[a-f0-9]{64}$'
    or p_ip_hash !~ '^[a-f0-9]{64}$'
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  -- Expired request fingerprints are opportunistically removed. Raw IPs are never stored.
  delete from public.guest_request_rate_limits
    where property_id = p_property_id
      and window_started_at <= now() - interval '1 day';

  -- Expired idempotency records may be safely removed and replaced.
  delete from public.idempotency_keys
    where property_id = p_property_id
      and expires_at <= now();

  insert into public.idempotency_keys (
    property_id, operation, key_hash, expires_at
  ) values (
    p_property_id, 'guest_reservation_request',
    p_idempotency_hash, p_idempotency_expires_at
  )
  on conflict (property_id, operation, key_hash) do nothing
  returning id into v_idempotency_id;

  if v_idempotency_id is null then
    select ik.response_body into v_response
      from public.idempotency_keys ik
      where ik.property_id = p_property_id
        and ik.operation = 'guest_reservation_request'
        and ik.key_hash = p_idempotency_hash
      for update;

    if v_response is not null then
      return v_response;
    end if;

    return jsonb_build_object('error', 'request_in_progress');
  end if;

  select coalesce(ps.pending_blocks_inventory, false)
    into v_pending_blocks_inventory
    from public.property_settings ps
    where ps.property_id = p_property_id;

  if v_pending_blocks_inventory then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'inventory_blocking_not_supported');
  end if;

  if not exists (
    select 1 from public.room_types rt
    where rt.property_id = p_property_id
      and rt.id = p_room_type_id
      and rt.active = true
      and rt.max_guests >= (p_adults + p_children)
  ) then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'room_type_unavailable');
  end if;

  -- Only a keyed fingerprint is stored. Raw IP addresses are never persisted.
  insert into public.guest_request_rate_limits (
    property_id, ip_hash, window_started_at, request_count
  ) values (
    p_property_id, p_ip_hash, now(), 1
  )
  on conflict (property_id, ip_hash) do update
    set window_started_at = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then now()
          else public.guest_request_rate_limits.window_started_at
        end,
        request_count = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then 1
          else public.guest_request_rate_limits.request_count + 1
        end
  returning request_count into v_request_count;

  if v_request_count > 5 then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'rate_limited');
  end if;

  insert into public.guests (
    property_id, full_name, email, phone_e164
  ) values (
    p_property_id, trim(p_full_name),
    nullif(lower(trim(coalesce(p_email, ''))), ''),
    nullif(trim(coalesce(p_phone_e164, '')), '')
  )
  returning id into v_guest_id;

  v_token_expires_at :=
    (p_check_out::timestamp at time zone 'Africa/Kampala') + interval '1 day';

  insert into public.reservations (
    property_id, guest_id, requested_room_type_id, public_reference,
    status, check_in, check_out, adults, children,
    currency_code, quote_snapshot, quote_version, guest_message,
    guest_status_token_hash, guest_status_token_expires_at
  ) values (
    p_property_id, v_guest_id, p_room_type_id, p_public_reference,
    'pending', p_check_in, p_check_out, p_adults, p_children,
    null,
    jsonb_build_object(
      'status', 'pending_management_quote',
      'reason', 'approved_rates_and_currency_not_configured'
    ),
    'pending-management-quote',
    nullif(trim(coalesce(p_guest_message, '')), ''),
    p_guest_status_token_hash, v_token_expires_at
  )
  returning id into v_reservation_id;

  insert into public.reservation_events (
    property_id, reservation_id, event_type, metadata
  ) values (
    p_property_id, v_reservation_id, 'request_received',
    jsonb_build_object(
      'channel', 'website',
      'flow', 'manual_request',
      'quote_status', 'pending_management_quote'
    )
  );

  v_response := jsonb_build_object(
    'reference', p_public_reference,
    'status', 'pending',
    'checkIn', p_check_in,
    'checkOut', p_check_out,
    'quoteStatus', 'pending_management_quote'
  );

  update public.idempotency_keys
    set response_status = 201,
        response_body = v_response
    where id = v_idempotency_id;

  return v_response;
end;
$$;

revoke all on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) from public, anon, authenticated;
grant execute on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) to service_role;
);

alter table public.reservations
  add constraint reservations_requested_room_type_fk
  foreign key (property_id, requested_room_type_id)
  references public.room_types(property_id, id)
  on delete restrict;

create index reservations_guest_status_token_idx
  on public.reservations(guest_status_token_hash)
  where guest_status_token_hash is not null;

create table public.guest_request_rate_limits (
  property_id uuid not null references public.properties(id) on delete cascade,
  ip_hash text not null,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0 check (request_count >= 0),
  primary key (property_id, ip_hash)
);

alter table public.guest_request_rate_limits enable row level security;
revoke all on public.guest_request_rate_limits from anon, authenticated;

create or replace function public.create_guest_reservation_request(
  p_property_id uuid,
  p_room_type_id uuid,
  p_full_name text,
  p_email text,
  p_phone_e164 text,
  p_check_in date,
  p_check_out date,
  p_adults smallint,
  p_children smallint,
  p_guest_message text,
  p_public_reference text,
  p_idempotency_hash text,
  p_idempotency_expires_at timestamptz,
  p_guest_status_token_hash text,
  p_ip_hash text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_idempotency_id uuid;
  v_response jsonb;
  v_reservation_id uuid;
  v_guest_id uuid;
  v_pending_blocks_inventory boolean := false;
  v_request_count integer;
  v_token_expires_at timestamptz;
begin
  if p_check_out <= p_check_in
    or p_check_out > p_check_in + 365
    or p_adults < 1 or p_adults > 30
    or p_children < 0 or p_children > 30
    or length(trim(p_full_name)) < 2
    or length(trim(p_full_name)) > 120
    or (nullif(trim(coalesce(p_email, '')), '') is null
        and nullif(trim(coalesce(p_phone_e164, '')), '') is null)
    or p_public_reference !~ '^EPH-[0-9A-HJKMNP-TV-Z]{16}$'
    or p_idempotency_hash !~ '^[a-f0-9]{64}$'
    or p_guest_status_token_hash !~ '^[a-f0-9]{64}$'
    or p_ip_hash !~ '^[a-f0-9]{64}$'
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  -- Expired request fingerprints are opportunistically removed. Raw IPs are never stored.
  delete from public.guest_request_rate_limits
    where property_id = p_property_id
      and window_started_at <= now() - interval '1 day';

  -- Expired idempotency records may be safely removed and replaced.
  delete from public.idempotency_keys
    where property_id = p_property_id
      and expires_at <= now();

  insert into public.idempotency_keys (
    property_id, operation, key_hash, expires_at
  ) values (
    p_property_id, 'guest_reservation_request',
    p_idempotency_hash, p_idempotency_expires_at
  )
  on conflict (property_id, operation, key_hash) do nothing
  returning id into v_idempotency_id;

  if v_idempotency_id is null then
    select ik.response_body into v_response
      from public.idempotency_keys ik
      where ik.property_id = p_property_id
        and ik.operation = 'guest_reservation_request'
        and ik.key_hash = p_idempotency_hash
      for update;

    if v_response is not null then
      return v_response;
    end if;

    return jsonb_build_object('error', 'request_in_progress');
  end if;

  select coalesce(ps.pending_blocks_inventory, false)
    into v_pending_blocks_inventory
    from public.property_settings ps
    where ps.property_id = p_property_id;

  if v_pending_blocks_inventory then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'inventory_blocking_not_supported');
  end if;

  if not exists (
    select 1 from public.room_types rt
    where rt.property_id = p_property_id
      and rt.id = p_room_type_id
      and rt.active = true
      and rt.max_guests >= (p_adults + p_children)
  ) then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'room_type_unavailable');
  end if;

  -- Only a keyed fingerprint is stored. Raw IP addresses are never persisted.
  insert into public.guest_request_rate_limits (
    property_id, ip_hash, window_started_at, request_count
  ) values (
    p_property_id, p_ip_hash, now(), 1
  )
  on conflict (property_id, ip_hash) do update
    set window_started_at = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then now()
          else public.guest_request_rate_limits.window_started_at
        end,
        request_count = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then 1
          else public.guest_request_rate_limits.request_count + 1
        end
  returning request_count into v_request_count;

  if v_request_count > 5 then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'rate_limited');
  end if;

  insert into public.guests (
    property_id, full_name, email, phone_e164
  ) values (
    p_property_id, trim(p_full_name),
    nullif(lower(trim(coalesce(p_email, ''))), ''),
    nullif(trim(coalesce(p_phone_e164, '')), '')
  )
  returning id into v_guest_id;

  v_token_expires_at :=
    (p_check_out::timestamp at time zone 'Africa/Kampala') + interval '1 day';

  insert into public.reservations (
    property_id, guest_id, requested_room_type_id, public_reference,
    status, check_in, check_out, adults, children,
    currency_code, quote_snapshot, quote_version, guest_message,
    guest_status_token_hash, guest_status_token_expires_at
  ) values (
    p_property_id, v_guest_id, p_room_type_id, p_public_reference,
    'pending', p_check_in, p_check_out, p_adults, p_children,
    null,
    jsonb_build_object(
      'status', 'pending_management_quote',
      'reason', 'approved_rates_and_currency_not_configured'
    ),
    'pending-management-quote',
    nullif(trim(coalesce(p_guest_message, '')), ''),
    p_guest_status_token_hash, v_token_expires_at
  )
  returning id into v_reservation_id;

  insert into public.reservation_events (
    property_id, reservation_id, event_type, metadata
  ) values (
    p_property_id, v_reservation_id, 'request_received',
    jsonb_build_object(
      'channel', 'website',
      'flow', 'manual_request',
      'quote_status', 'pending_management_quote'
    )
  );

  v_response := jsonb_build_object(
    'reference', p_public_reference,
    'status', 'pending',
    'checkIn', p_check_in,
    'checkOut', p_check_out,
    'quoteStatus', 'pending_management_quote'
  );

  update public.idempotency_keys
    set response_status = 201,
        response_body = v_response
    where id = v_idempotency_id;

  return v_response;
end;
$$;

revoke all on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) from public, anon, authenticated;
grant execute on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) to service_role;
)
    or (p_phone_e164 is not null and p_phone_e164 !~ '^\+[1-9][0-9]{7,14}    or p_guest_status_token_hash !~ '^[a-f0-9]{64}$'
    or p_ip_hash !~ '^[a-f0-9]{64}$'
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  -- Expired request fingerprints are opportunistically removed. Raw IPs are never stored.
  delete from public.guest_request_rate_limits
    where property_id = p_property_id
      and window_started_at <= now() - interval '1 day';

  -- Expired idempotency records may be safely removed and replaced.
  delete from public.idempotency_keys
    where property_id = p_property_id
      and expires_at <= now();

  insert into public.idempotency_keys (
    property_id, operation, key_hash, expires_at
  ) values (
    p_property_id, 'guest_reservation_request',
    p_idempotency_hash, p_idempotency_expires_at
  )
  on conflict (property_id, operation, key_hash) do nothing
  returning id into v_idempotency_id;

  if v_idempotency_id is null then
    select ik.response_body into v_response
      from public.idempotency_keys ik
      where ik.property_id = p_property_id
        and ik.operation = 'guest_reservation_request'
        and ik.key_hash = p_idempotency_hash
      for update;

    if v_response is not null then
      return v_response;
    end if;

    return jsonb_build_object('error', 'request_in_progress');
  end if;

  select coalesce(ps.pending_blocks_inventory, false)
    into v_pending_blocks_inventory
    from public.property_settings ps
    where ps.property_id = p_property_id;

  if v_pending_blocks_inventory then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'inventory_blocking_not_supported');
  end if;

  if not exists (
    select 1 from public.room_types rt
    where rt.property_id = p_property_id
      and rt.id = p_room_type_id
      and rt.active = true
      and rt.max_guests >= (p_adults + p_children)
  ) then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'room_type_unavailable');
  end if;

  -- Only a keyed fingerprint is stored. Raw IP addresses are never persisted.
  insert into public.guest_request_rate_limits (
    property_id, ip_hash, window_started_at, request_count
  ) values (
    p_property_id, p_ip_hash, now(), 1
  )
  on conflict (property_id, ip_hash) do update
    set window_started_at = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then now()
          else public.guest_request_rate_limits.window_started_at
        end,
        request_count = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then 1
          else public.guest_request_rate_limits.request_count + 1
        end
  returning request_count into v_request_count;

  if v_request_count > 5 then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'rate_limited');
  end if;

  insert into public.guests (
    property_id, full_name, email, phone_e164
  ) values (
    p_property_id, trim(p_full_name),
    nullif(lower(trim(coalesce(p_email, ''))), ''),
    nullif(trim(coalesce(p_phone_e164, '')), '')
  )
  returning id into v_guest_id;

  v_token_expires_at :=
    (p_check_out::timestamp at time zone 'Africa/Kampala') + interval '1 day';

  insert into public.reservations (
    property_id, guest_id, requested_room_type_id, public_reference,
    status, check_in, check_out, adults, children,
    currency_code, quote_snapshot, quote_version, guest_message,
    guest_status_token_hash, guest_status_token_expires_at
  ) values (
    p_property_id, v_guest_id, p_room_type_id, p_public_reference,
    'pending', p_check_in, p_check_out, p_adults, p_children,
    null,
    jsonb_build_object(
      'status', 'pending_management_quote',
      'reason', 'approved_rates_and_currency_not_configured'
    ),
    'pending-management-quote',
    nullif(trim(coalesce(p_guest_message, '')), ''),
    p_guest_status_token_hash, v_token_expires_at
  )
  returning id into v_reservation_id;

  insert into public.reservation_events (
    property_id, reservation_id, event_type, metadata
  ) values (
    p_property_id, v_reservation_id, 'request_received',
    jsonb_build_object(
      'channel', 'website',
      'flow', 'manual_request',
      'quote_status', 'pending_management_quote'
    )
  );

  v_response := jsonb_build_object(
    'reference', p_public_reference,
    'status', 'pending',
    'checkIn', p_check_in,
    'checkOut', p_check_out,
    'quoteStatus', 'pending_management_quote'
  );

  update public.idempotency_keys
    set response_status = 201,
        response_body = v_response
    where id = v_idempotency_id;

  return v_response;
end;
$$;

revoke all on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) from public, anon, authenticated;
grant execute on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) to service_role;
);

alter table public.reservations
  add constraint reservations_requested_room_type_fk
  foreign key (property_id, requested_room_type_id)
  references public.room_types(property_id, id)
  on delete restrict;

create index reservations_guest_status_token_idx
  on public.reservations(guest_status_token_hash)
  where guest_status_token_hash is not null;

create table public.guest_request_rate_limits (
  property_id uuid not null references public.properties(id) on delete cascade,
  ip_hash text not null,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0 check (request_count >= 0),
  primary key (property_id, ip_hash)
);

alter table public.guest_request_rate_limits enable row level security;
revoke all on public.guest_request_rate_limits from anon, authenticated;

create or replace function public.create_guest_reservation_request(
  p_property_id uuid,
  p_room_type_id uuid,
  p_full_name text,
  p_email text,
  p_phone_e164 text,
  p_check_in date,
  p_check_out date,
  p_adults smallint,
  p_children smallint,
  p_guest_message text,
  p_public_reference text,
  p_idempotency_hash text,
  p_idempotency_expires_at timestamptz,
  p_guest_status_token_hash text,
  p_ip_hash text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_idempotency_id uuid;
  v_response jsonb;
  v_reservation_id uuid;
  v_guest_id uuid;
  v_pending_blocks_inventory boolean := false;
  v_request_count integer;
  v_token_expires_at timestamptz;
begin
  if p_check_out <= p_check_in
    or p_check_out > p_check_in + 365
    or p_adults < 1 or p_adults > 30
    or p_children < 0 or p_children > 30
    or length(trim(p_full_name)) < 2
    or length(trim(p_full_name)) > 120
    or (nullif(trim(coalesce(p_email, '')), '') is null
        and nullif(trim(coalesce(p_phone_e164, '')), '') is null)
    or p_public_reference !~ '^EPH-[0-9A-HJKMNP-TV-Z]{16}$'
    or p_idempotency_hash !~ '^[a-f0-9]{64}$'
    or p_guest_status_token_hash !~ '^[a-f0-9]{64}$'
    or p_ip_hash !~ '^[a-f0-9]{64}$'
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  -- Expired request fingerprints are opportunistically removed. Raw IPs are never stored.
  delete from public.guest_request_rate_limits
    where property_id = p_property_id
      and window_started_at <= now() - interval '1 day';

  -- Expired idempotency records may be safely removed and replaced.
  delete from public.idempotency_keys
    where property_id = p_property_id
      and expires_at <= now();

  insert into public.idempotency_keys (
    property_id, operation, key_hash, expires_at
  ) values (
    p_property_id, 'guest_reservation_request',
    p_idempotency_hash, p_idempotency_expires_at
  )
  on conflict (property_id, operation, key_hash) do nothing
  returning id into v_idempotency_id;

  if v_idempotency_id is null then
    select ik.response_body into v_response
      from public.idempotency_keys ik
      where ik.property_id = p_property_id
        and ik.operation = 'guest_reservation_request'
        and ik.key_hash = p_idempotency_hash
      for update;

    if v_response is not null then
      return v_response;
    end if;

    return jsonb_build_object('error', 'request_in_progress');
  end if;

  select coalesce(ps.pending_blocks_inventory, false)
    into v_pending_blocks_inventory
    from public.property_settings ps
    where ps.property_id = p_property_id;

  if v_pending_blocks_inventory then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'inventory_blocking_not_supported');
  end if;

  if not exists (
    select 1 from public.room_types rt
    where rt.property_id = p_property_id
      and rt.id = p_room_type_id
      and rt.active = true
      and rt.max_guests >= (p_adults + p_children)
  ) then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'room_type_unavailable');
  end if;

  -- Only a keyed fingerprint is stored. Raw IP addresses are never persisted.
  insert into public.guest_request_rate_limits (
    property_id, ip_hash, window_started_at, request_count
  ) values (
    p_property_id, p_ip_hash, now(), 1
  )
  on conflict (property_id, ip_hash) do update
    set window_started_at = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then now()
          else public.guest_request_rate_limits.window_started_at
        end,
        request_count = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then 1
          else public.guest_request_rate_limits.request_count + 1
        end
  returning request_count into v_request_count;

  if v_request_count > 5 then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'rate_limited');
  end if;

  insert into public.guests (
    property_id, full_name, email, phone_e164
  ) values (
    p_property_id, trim(p_full_name),
    nullif(lower(trim(coalesce(p_email, ''))), ''),
    nullif(trim(coalesce(p_phone_e164, '')), '')
  )
  returning id into v_guest_id;

  v_token_expires_at :=
    (p_check_out::timestamp at time zone 'Africa/Kampala') + interval '1 day';

  insert into public.reservations (
    property_id, guest_id, requested_room_type_id, public_reference,
    status, check_in, check_out, adults, children,
    currency_code, quote_snapshot, quote_version, guest_message,
    guest_status_token_hash, guest_status_token_expires_at
  ) values (
    p_property_id, v_guest_id, p_room_type_id, p_public_reference,
    'pending', p_check_in, p_check_out, p_adults, p_children,
    null,
    jsonb_build_object(
      'status', 'pending_management_quote',
      'reason', 'approved_rates_and_currency_not_configured'
    ),
    'pending-management-quote',
    nullif(trim(coalesce(p_guest_message, '')), ''),
    p_guest_status_token_hash, v_token_expires_at
  )
  returning id into v_reservation_id;

  insert into public.reservation_events (
    property_id, reservation_id, event_type, metadata
  ) values (
    p_property_id, v_reservation_id, 'request_received',
    jsonb_build_object(
      'channel', 'website',
      'flow', 'manual_request',
      'quote_status', 'pending_management_quote'
    )
  );

  v_response := jsonb_build_object(
    'reference', p_public_reference,
    'status', 'pending',
    'checkIn', p_check_in,
    'checkOut', p_check_out,
    'quoteStatus', 'pending_management_quote'
  );

  update public.idempotency_keys
    set response_status = 201,
        response_body = v_response
    where id = v_idempotency_id;

  return v_response;
end;
$$;

revoke all on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) from public, anon, authenticated;
grant execute on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) to service_role;
)
    or length(coalesce(p_guest_message, '')) > 1000
    or p_guest_status_token_hash !~ '^[a-f0-9]{64}$'
    or p_ip_hash !~ '^[a-f0-9]{64}$'
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  -- Expired request fingerprints are opportunistically removed. Raw IPs are never stored.
  delete from public.guest_request_rate_limits
    where property_id = p_property_id
      and window_started_at <= now() - interval '1 day';

  -- Expired idempotency records may be safely removed and replaced.
  delete from public.idempotency_keys
    where property_id = p_property_id
      and expires_at <= now();

  insert into public.idempotency_keys (
    property_id, operation, key_hash, expires_at
  ) values (
    p_property_id, 'guest_reservation_request',
    p_idempotency_hash, p_idempotency_expires_at
  )
  on conflict (property_id, operation, key_hash) do nothing
  returning id into v_idempotency_id;

  if v_idempotency_id is null then
    select ik.response_body into v_response
      from public.idempotency_keys ik
      where ik.property_id = p_property_id
        and ik.operation = 'guest_reservation_request'
        and ik.key_hash = p_idempotency_hash
      for update;

    if v_response is not null then
      return v_response;
    end if;

    return jsonb_build_object('error', 'request_in_progress');
  end if;

  select coalesce(ps.pending_blocks_inventory, false)
    into v_pending_blocks_inventory
    from public.property_settings ps
    where ps.property_id = p_property_id;

  if v_pending_blocks_inventory then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'inventory_blocking_not_supported');
  end if;

  if not exists (
    select 1 from public.room_types rt
    where rt.property_id = p_property_id
      and rt.id = p_room_type_id
      and rt.active = true
      and rt.max_guests >= (p_adults + p_children)
  ) then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'room_type_unavailable');
  end if;

  -- Only a keyed fingerprint is stored. Raw IP addresses are never persisted.
  insert into public.guest_request_rate_limits (
    property_id, ip_hash, window_started_at, request_count
  ) values (
    p_property_id, p_ip_hash, now(), 1
  )
  on conflict (property_id, ip_hash) do update
    set window_started_at = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then now()
          else public.guest_request_rate_limits.window_started_at
        end,
        request_count = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then 1
          else public.guest_request_rate_limits.request_count + 1
        end
  returning request_count into v_request_count;

  if v_request_count > 5 then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'rate_limited');
  end if;

  insert into public.guests (
    property_id, full_name, email, phone_e164
  ) values (
    p_property_id, trim(p_full_name),
    nullif(lower(trim(coalesce(p_email, ''))), ''),
    nullif(trim(coalesce(p_phone_e164, '')), '')
  )
  returning id into v_guest_id;

  v_token_expires_at :=
    (p_check_out::timestamp at time zone 'Africa/Kampala') + interval '1 day';

  insert into public.reservations (
    property_id, guest_id, requested_room_type_id, public_reference,
    status, check_in, check_out, adults, children,
    currency_code, quote_snapshot, quote_version, guest_message,
    guest_status_token_hash, guest_status_token_expires_at
  ) values (
    p_property_id, v_guest_id, p_room_type_id, p_public_reference,
    'pending', p_check_in, p_check_out, p_adults, p_children,
    null,
    jsonb_build_object(
      'status', 'pending_management_quote',
      'reason', 'approved_rates_and_currency_not_configured'
    ),
    'pending-management-quote',
    nullif(trim(coalesce(p_guest_message, '')), ''),
    p_guest_status_token_hash, v_token_expires_at
  )
  returning id into v_reservation_id;

  insert into public.reservation_events (
    property_id, reservation_id, event_type, metadata
  ) values (
    p_property_id, v_reservation_id, 'request_received',
    jsonb_build_object(
      'channel', 'website',
      'flow', 'manual_request',
      'quote_status', 'pending_management_quote'
    )
  );

  v_response := jsonb_build_object(
    'reference', p_public_reference,
    'status', 'pending',
    'checkIn', p_check_in,
    'checkOut', p_check_out,
    'quoteStatus', 'pending_management_quote'
  );

  update public.idempotency_keys
    set response_status = 201,
        response_body = v_response
    where id = v_idempotency_id;

  return v_response;
end;
$$;

revoke all on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) from public, anon, authenticated;
grant execute on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) to service_role;
);

alter table public.reservations
  add constraint reservations_requested_room_type_fk
  foreign key (property_id, requested_room_type_id)
  references public.room_types(property_id, id)
  on delete restrict;

create index reservations_guest_status_token_idx
  on public.reservations(guest_status_token_hash)
  where guest_status_token_hash is not null;

create table public.guest_request_rate_limits (
  property_id uuid not null references public.properties(id) on delete cascade,
  ip_hash text not null,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0 check (request_count >= 0),
  primary key (property_id, ip_hash)
);

alter table public.guest_request_rate_limits enable row level security;
revoke all on public.guest_request_rate_limits from anon, authenticated;

create or replace function public.create_guest_reservation_request(
  p_property_id uuid,
  p_room_type_id uuid,
  p_full_name text,
  p_email text,
  p_phone_e164 text,
  p_check_in date,
  p_check_out date,
  p_adults smallint,
  p_children smallint,
  p_guest_message text,
  p_public_reference text,
  p_idempotency_hash text,
  p_idempotency_expires_at timestamptz,
  p_guest_status_token_hash text,
  p_ip_hash text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_idempotency_id uuid;
  v_response jsonb;
  v_reservation_id uuid;
  v_guest_id uuid;
  v_pending_blocks_inventory boolean := false;
  v_request_count integer;
  v_token_expires_at timestamptz;
begin
  if p_check_out <= p_check_in
    or p_check_out > p_check_in + 365
    or p_adults < 1 or p_adults > 30
    or p_children < 0 or p_children > 30
    or length(trim(p_full_name)) < 2
    or length(trim(p_full_name)) > 120
    or (nullif(trim(coalesce(p_email, '')), '') is null
        and nullif(trim(coalesce(p_phone_e164, '')), '') is null)
    or p_public_reference !~ '^EPH-[0-9A-HJKMNP-TV-Z]{16}$'
    or p_idempotency_hash !~ '^[a-f0-9]{64}$'
    or p_guest_status_token_hash !~ '^[a-f0-9]{64}$'
    or p_ip_hash !~ '^[a-f0-9]{64}$'
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  -- Expired request fingerprints are opportunistically removed. Raw IPs are never stored.
  delete from public.guest_request_rate_limits
    where property_id = p_property_id
      and window_started_at <= now() - interval '1 day';

  -- Expired idempotency records may be safely removed and replaced.
  delete from public.idempotency_keys
    where property_id = p_property_id
      and expires_at <= now();

  insert into public.idempotency_keys (
    property_id, operation, key_hash, expires_at
  ) values (
    p_property_id, 'guest_reservation_request',
    p_idempotency_hash, p_idempotency_expires_at
  )
  on conflict (property_id, operation, key_hash) do nothing
  returning id into v_idempotency_id;

  if v_idempotency_id is null then
    select ik.response_body into v_response
      from public.idempotency_keys ik
      where ik.property_id = p_property_id
        and ik.operation = 'guest_reservation_request'
        and ik.key_hash = p_idempotency_hash
      for update;

    if v_response is not null then
      return v_response;
    end if;

    return jsonb_build_object('error', 'request_in_progress');
  end if;

  select coalesce(ps.pending_blocks_inventory, false)
    into v_pending_blocks_inventory
    from public.property_settings ps
    where ps.property_id = p_property_id;

  if v_pending_blocks_inventory then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'inventory_blocking_not_supported');
  end if;

  if not exists (
    select 1 from public.room_types rt
    where rt.property_id = p_property_id
      and rt.id = p_room_type_id
      and rt.active = true
      and rt.max_guests >= (p_adults + p_children)
  ) then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'room_type_unavailable');
  end if;

  -- Only a keyed fingerprint is stored. Raw IP addresses are never persisted.
  insert into public.guest_request_rate_limits (
    property_id, ip_hash, window_started_at, request_count
  ) values (
    p_property_id, p_ip_hash, now(), 1
  )
  on conflict (property_id, ip_hash) do update
    set window_started_at = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then now()
          else public.guest_request_rate_limits.window_started_at
        end,
        request_count = case
          when public.guest_request_rate_limits.window_started_at
            <= now() - interval '15 minutes' then 1
          else public.guest_request_rate_limits.request_count + 1
        end
  returning request_count into v_request_count;

  if v_request_count > 5 then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'rate_limited');
  end if;

  insert into public.guests (
    property_id, full_name, email, phone_e164
  ) values (
    p_property_id, trim(p_full_name),
    nullif(lower(trim(coalesce(p_email, ''))), ''),
    nullif(trim(coalesce(p_phone_e164, '')), '')
  )
  returning id into v_guest_id;

  v_token_expires_at :=
    (p_check_out::timestamp at time zone 'Africa/Kampala') + interval '1 day';

  insert into public.reservations (
    property_id, guest_id, requested_room_type_id, public_reference,
    status, check_in, check_out, adults, children,
    currency_code, quote_snapshot, quote_version, guest_message,
    guest_status_token_hash, guest_status_token_expires_at
  ) values (
    p_property_id, v_guest_id, p_room_type_id, p_public_reference,
    'pending', p_check_in, p_check_out, p_adults, p_children,
    null,
    jsonb_build_object(
      'status', 'pending_management_quote',
      'reason', 'approved_rates_and_currency_not_configured'
    ),
    'pending-management-quote',
    nullif(trim(coalesce(p_guest_message, '')), ''),
    p_guest_status_token_hash, v_token_expires_at
  )
  returning id into v_reservation_id;

  insert into public.reservation_events (
    property_id, reservation_id, event_type, metadata
  ) values (
    p_property_id, v_reservation_id, 'request_received',
    jsonb_build_object(
      'channel', 'website',
      'flow', 'manual_request',
      'quote_status', 'pending_management_quote'
    )
  );

  v_response := jsonb_build_object(
    'reference', p_public_reference,
    'status', 'pending',
    'checkIn', p_check_in,
    'checkOut', p_check_out,
    'quoteStatus', 'pending_management_quote'
  );

  update public.idempotency_keys
    set response_status = 201,
        response_body = v_response
    where id = v_idempotency_id;

  return v_response;
end;
$$;

revoke all on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) from public, anon, authenticated;
grant execute on function public.create_guest_reservation_request(
  uuid, uuid, text, text, text, date, date, smallint, smallint, text,
  text, text, timestamptz, text, text
) to service_role;
