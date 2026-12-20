-- Reconcile Meta delivery receipts and enforce inbound STOP-style opt-outs.
-- All entry points are service-role only; the webhook validates Meta signatures first.

create or replace function public.opt_out_whatsapp_contact(
  p_property_id uuid,
  p_wa_id text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_property_id is null or p_wa_id is null or p_wa_id !~ '^[0-9]{7,20}$' then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  insert into public.whatsapp_contact_preferences (
    property_id, wa_id, opted_in, consent_source, captured_at, opted_out_at, updated_at
  ) values (
    p_property_id, p_wa_id, false, 'whatsapp_keyword', null, now(), now()
  )
  on conflict (property_id, wa_id) do update
    set opted_in = false,
        consent_source = 'whatsapp_keyword',
        opted_out_at = now(),
        updated_at = now();

  return jsonb_build_object('status', 'opted_out');
end;
$$;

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
  v_updated integer;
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

  update public.whatsapp_messages
    set delivery_status = p_status
    where property_id = p_property_id
      and provider_message_id = p_provider_message_id;
  get diagnostics v_updated = row_count;

  return jsonb_build_object(
    'status', case when v_updated > 0 then 'updated' else 'not_found' end
  );
end;
$$;

revoke all on function public.opt_out_whatsapp_contact(uuid, text)
  from public, anon, authenticated;
grant execute on function public.opt_out_whatsapp_contact(uuid, text)
  to service_role;

revoke all on function public.reconcile_whatsapp_message_status(uuid, text, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.reconcile_whatsapp_message_status(uuid, text, text, text, timestamptz)
  to service_role;
