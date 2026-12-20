-- Durable, provider-neutral notification outbox.
-- Event capture is transactional; delivery remains asynchronous and disabled
-- until a hotel-owned provider is explicitly configured and approved.

create table public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  source_type text not null check (source_type in ('reservation_event', 'enquiry')),
  source_id uuid not null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now(),
  unique (property_id, source_type, source_id),
  unique (property_id, id)
);
create index notification_outbox_property_created_idx
  on public.notification_outbox(property_id, created_at desc);

create table public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null,
  outbox_id uuid not null,
  channel text not null check (channel in ('email', 'whatsapp', 'staff')),
  recipient_ref uuid,
  template_key text not null check (template_key ~ '^[a-z][a-z0-9_]{2,79}$'),
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'retry', 'delivered', 'dead', 'suppressed')),
  attempts integer not null default 0 check (attempts between 0 and 8),
  max_attempts integer not null default 8 check (max_attempts between 1 and 8),
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  lock_token uuid,
  provider_message_id text,
  last_error_code text check (
    last_error_code is null or last_error_code ~ '^[a-z0-9_.-]{1,80}$'
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  delivered_at timestamptz,
  foreign key (property_id, outbox_id)
    references public.notification_outbox(property_id, id) on delete restrict,
  check (
    (status = 'processing' and locked_at is not null and lock_token is not null)
    or (status <> 'processing' and locked_at is null and lock_token is null)
  ),
  check ((status = 'delivered') = (delivered_at is not null))
);
create unique index notification_deliveries_idempotency_idx
  on public.notification_deliveries(
    outbox_id, channel, coalesce(recipient_ref, '00000000-0000-4000-8000-000000000000'::uuid)
  );
create index notification_deliveries_due_idx
  on public.notification_deliveries(status, next_attempt_at)
  where status in ('queued', 'retry', 'processing');

alter table public.notification_outbox enable row level security;
alter table public.notification_deliveries enable row level security;
revoke all on public.notification_outbox, public.notification_deliveries
  from anon, authenticated;

-- Capture reservation lifecycle events without copying guest PII into the queue.
create or replace function public.capture_reservation_notification()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_outbox_id uuid;
  v_guest_id uuid;
  v_has_email boolean;
  v_has_phone boolean;
  v_template text;
begin
  insert into public.notification_outbox (
    property_id, source_type, source_id, event_type, payload
  ) values (
    new.property_id, 'reservation_event', new.id, new.event_type,
    jsonb_build_object('reservation_id', new.reservation_id)
  )
  on conflict (property_id, source_type, source_id) do nothing
  returning id into v_outbox_id;

  if v_outbox_id is null then
    return new;
  end if;

  v_template := case new.event_type
    when 'request_received' then 'reservation_request_received'
    when 'staff_confirmed' then 'reservation_confirmed'
    when 'staff_declined' then 'reservation_unavailable'
    when 'alternative_offered' then 'reservation_alternative_offered'
    else null
  end;

  if v_template is null then
    return new;
  end if;

  insert into public.notification_deliveries (
    property_id, outbox_id, channel, recipient_ref, template_key
  ) values (
    new.property_id, v_outbox_id, 'staff', null, 'reservation_event_alert'
  );

  select r.guest_id, (g.email is not null), (g.phone_e164 is not null)
    into v_guest_id, v_has_email, v_has_phone
    from public.reservations r
    join public.guests g
      on g.property_id = r.property_id and g.id = r.guest_id
    where r.property_id = new.property_id and r.id = new.reservation_id;

  if v_guest_id is not null and v_has_email then
    insert into public.notification_deliveries (
      property_id, outbox_id, channel, recipient_ref, template_key
    ) values (
      new.property_id, v_outbox_id, 'email', v_guest_id, v_template
    );
  end if;

  if v_guest_id is not null and v_has_phone then
    insert into public.notification_deliveries (
      property_id, outbox_id, channel, recipient_ref, template_key
    ) values (
      new.property_id, v_outbox_id, 'whatsapp', v_guest_id, v_template
    );
  end if;

  return new;
end;
$$;

create trigger reservation_event_notification_outbox
after insert on public.reservation_events
for each row execute function public.capture_reservation_notification();

-- Enquiries create an internal staff alert only. No external message is sent.
create or replace function public.capture_enquiry_notification()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_outbox_id uuid;
begin
  insert into public.notification_outbox (
    property_id, source_type, source_id, event_type, payload
  ) values (
    new.property_id, 'enquiry', new.id, 'enquiry_received',
    jsonb_build_object('enquiry_id', new.id, 'kind', new.kind)
  )
  on conflict (property_id, source_type, source_id) do nothing
  returning id into v_outbox_id;

  if v_outbox_id is not null then
    insert into public.notification_deliveries (
      property_id, outbox_id, channel, recipient_ref, template_key
    ) values (
      new.property_id, v_outbox_id, 'staff', null, 'enquiry_received_alert'
    );
  end if;

  return new;
end;
$$;

create trigger enquiry_notification_outbox
after insert on public.enquiries
for each row execute function public.capture_enquiry_notification();

-- Claim work with SKIP LOCKED so concurrent workers cannot own the same row.
-- A crashed worker's lease becomes claimable after two minutes.
create or replace function public.claim_notification_deliveries(p_limit integer default 20)
returns setof public.notification_deliveries
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_limit is null or p_limit < 1 or p_limit > 50 then
    raise exception 'p_limit must be between 1 and 50';
  end if;

  update public.notification_deliveries
    set status = 'dead',
        locked_at = null,
        lock_token = null,
        last_error_code = 'worker_lease_expired',
        updated_at = now()
    where status = 'processing'
      and locked_at < now() - interval '2 minutes'
      and attempts >= max_attempts;

  return query
  with candidates as (
    select d.id
    from public.notification_deliveries d
    where (
      (d.status in ('queued', 'retry') and d.next_attempt_at <= now())
      or (d.status = 'processing' and d.locked_at < now() - interval '2 minutes')
    )
    and d.attempts < d.max_attempts
    order by d.next_attempt_at, d.created_at
    for update skip locked
    limit p_limit
  )
  update public.notification_deliveries d
    set status = 'processing',
        attempts = d.attempts + 1,
        locked_at = now(),
        lock_token = gen_random_uuid(),
        updated_at = now()
    from candidates c
    where d.id = c.id
    returning d.*;
end;
$$;

-- A worker must present its lease token. Retry scheduling is bounded to 24h;
-- the final attempt is moved to dead instead of being retried forever.
create or replace function public.finish_notification_delivery(
  p_delivery_id uuid,
  p_lock_token uuid,
  p_outcome text,
  p_provider_message_id text default null,
  p_error_code text default null,
  p_retry_at timestamptz default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_delivery public.notification_deliveries%rowtype;
  v_status text;
begin
  if p_delivery_id is null or p_lock_token is null
    or p_outcome is null
    or p_outcome not in ('delivered', 'retry', 'suppressed', 'dead')
    or (p_provider_message_id is not null and length(p_provider_message_id) > 200)
    or (p_error_code is not null and p_error_code !~ '^[a-z0-9_.-]{1,80}$')
    or (p_outcome = 'retry' and (
      p_retry_at is null or p_retry_at < now()
      or p_retry_at > now() + interval '24 hours'
    ))
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  select d.* into v_delivery
    from public.notification_deliveries d
    where d.id = p_delivery_id
    for update;

  if not found or v_delivery.status <> 'processing'
    or v_delivery.lock_token is distinct from p_lock_token
  then
    return jsonb_build_object('error', 'lease_lost');
  end if;

  v_status := case
    when p_outcome = 'retry' and v_delivery.attempts >= v_delivery.max_attempts
      then 'dead'
    else p_outcome
  end;

  update public.notification_deliveries
    set status = v_status,
        next_attempt_at = case when v_status = 'retry' then p_retry_at else next_attempt_at end,
        provider_message_id = case when v_status = 'delivered' then p_provider_message_id else provider_message_id end,
        last_error_code = case when v_status in ('retry', 'dead') then p_error_code else null end,
        delivered_at = case when v_status = 'delivered' then now() else null end,
        locked_at = null,
        lock_token = null,
        updated_at = now()
    where id = p_delivery_id;

  return jsonb_build_object('status', v_status);
end;
$$;

revoke all on function public.capture_reservation_notification() from public, anon, authenticated;
revoke all on function public.capture_enquiry_notification() from public, anon, authenticated;
revoke all on function public.claim_notification_deliveries(integer) from public, anon, authenticated;
revoke all on function public.finish_notification_delivery(uuid, uuid, text, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.claim_notification_deliveries(integer) to service_role;
grant execute on function public.finish_notification_delivery(uuid, uuid, text, text, text, timestamptz)
  to service_role;
