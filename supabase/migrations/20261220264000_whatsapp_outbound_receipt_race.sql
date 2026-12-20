-- Close the race where Meta can emit a delivery receipt before the
-- notification worker has persisted the provider message ID.

create or replace function public.apply_whatsapp_receipt_to_notification_delivery()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
  v_error_code text;
  v_provider_timestamp timestamptz;
begin
  if new.channel <> 'whatsapp'
    or new.provider_message_id is null
    or new.status <> 'delivered'
  then
    return new;
  end if;

  select r.delivery_status, r.safe_error_code, r.provider_timestamp
    into v_status, v_error_code, v_provider_timestamp
    from public.whatsapp_webhook_receipts r
    where r.property_id = new.property_id
      and r.provider_message_id = new.provider_message_id;

  if not found or v_status is null then
    return new;
  end if;

  if v_status = 'failed' then
    new.status := 'dead';
    new.delivered_at := null;
    new.last_error_code := coalesce(v_error_code, 'meta_delivery_failed');
  else
    new.status := 'delivered';
    new.delivered_at := coalesce(v_provider_timestamp, new.delivered_at, now());
    new.last_error_code := null;
  end if;

  return new;
end;
$$;

create trigger notification_delivery_apply_whatsapp_receipt
before update of provider_message_id, status on public.notification_deliveries
for each row execute function public.apply_whatsapp_receipt_to_notification_delivery();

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

  select d.* into v_delivery
    from public.notification_deliveries d
    where d.id = p_delivery_id;

  return jsonb_build_object('status', v_delivery.status);
end;
$$;

revoke all on function public.apply_whatsapp_receipt_to_notification_delivery()
  from public, anon, authenticated;
revoke all on function public.finish_notification_delivery(uuid, uuid, text, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.finish_notification_delivery(uuid, uuid, text, text, text, timestamptz)
  to service_role;
