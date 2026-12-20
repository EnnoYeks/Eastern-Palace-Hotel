-- Reconcile Meta delivery receipts with both the staff inbox ledger and
-- notification outbox. Status receipts may arrive before the worker finishes,
-- so the provider receipt is the authoritative final state.

alter table public.whatsapp_webhook_receipts
  add column delivery_status text
    check (delivery_status is null or delivery_status in ('sent', 'delivered', 'read', 'failed')),
  add column safe_error_code text
    check (safe_error_code is null or safe_error_code ~ '^meta_[0-9]{1,8}$'),
  add column provider_timestamp timestamptz;

create or replace function public.reconcile_whatsapp_message_status(
  p_property_id uuid,
  p_provider_message_id text,
  p_status text,
  p_error_code text default null,
  p_provider_timestamp timestamptz default now()
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_messages_updated integer := 0;
  v_deliveries_updated integer := 0;
begin
  if p_property_id is null
    or p_provider_message_id is null
    or length(p_provider_message_id) < 1
    or length(p_provider_message_id) > 200
    or p_status is null
    or p_status not in ('sent', 'delivered', 'read', 'failed')
    or (p_error_code is not null and p_error_code !~ '^meta_[0-9]{1,8}$')
    or p_provider_timestamp is null
    or p_provider_timestamp > now() + interval '10 minutes'
    or p_provider_timestamp < now() - interval '90 days'
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  insert into public.whatsapp_webhook_receipts (
    property_id, provider_message_id, delivery_status,
    safe_error_code, provider_timestamp
  ) values (
    p_property_id, p_provider_message_id, p_status,
    p_error_code, p_provider_timestamp
  )
  on conflict (property_id, provider_message_id) do update
    set delivery_status = excluded.delivery_status,
        safe_error_code = excluded.safe_error_code,
        provider_timestamp = excluded.provider_timestamp
    where public.whatsapp_webhook_receipts.provider_timestamp is null
      or excluded.provider_timestamp >= public.whatsapp_webhook_receipts.provider_timestamp;

  update public.whatsapp_messages
    set delivery_status = p_status
    where property_id = p_property_id
      and provider_message_id = p_provider_message_id;
  get diagnostics v_messages_updated = row_count;

  update public.notification_deliveries
    set status = case when p_status = 'failed' then 'dead' else 'delivered' end,
        delivered_at = case when p_status = 'failed' then null else p_provider_timestamp end,
        last_error_code = case
          when p_status = 'failed' then coalesce(p_error_code, 'meta_delivery_failed')
          else null
        end,
        locked_at = null,
        lock_token = null,
        updated_at = now()
    where property_id = p_property_id
      and channel = 'whatsapp'
      and provider_message_id = p_provider_message_id;
  get diagnostics v_deliveries_updated = row_count;

  return jsonb_build_object(
    'status', case
      when v_messages_updated > 0 or v_deliveries_updated > 0 then 'updated'
      else 'recorded'
    end,
    'messages_updated', v_messages_updated,
    'deliveries_updated', v_deliveries_updated
  );
end;
$$;

revoke all on function public.reconcile_whatsapp_message_status(uuid, text, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.reconcile_whatsapp_message_status(uuid, text, text, text, timestamptz)
  to service_role;
