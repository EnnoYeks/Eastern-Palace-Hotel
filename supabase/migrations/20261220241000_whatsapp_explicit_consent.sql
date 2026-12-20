-- Explicit, auditable WhatsApp service-update opt-in recorded by hotel staff.
-- The application route remains disabled until management approves a notice version.

alter table public.whatsapp_contact_preferences
  add column recorded_by uuid references auth.users(id) on delete restrict;

create or replace function public.record_whatsapp_contact_consent(
  p_property_id uuid,
  p_actor_user_id uuid,
  p_wa_id text,
  p_consent_text_version text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_property_id is null
    or p_actor_user_id is null
    or p_wa_id is null
    or p_wa_id !~ '^[0-9]{7,20}$'
    or p_consent_text_version is null
    or p_consent_text_version !~ '^[A-Za-z0-9._-]{1,40}$'
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  if not exists (
    select 1
    from public.staff_roles sr
    where sr.property_id = p_property_id
      and sr.user_id = p_actor_user_id
      and sr.role in ('owner', 'manager', 'reception')
  ) then
    return jsonb_build_object('error', 'forbidden');
  end if;

  insert into public.whatsapp_contact_preferences (
    property_id, wa_id, opted_in, consent_source, consent_text_version,
    captured_at, opted_out_at, recorded_by, updated_at
  ) values (
    p_property_id, p_wa_id, true, 'staff_recorded', p_consent_text_version,
    now(), null, p_actor_user_id, now()
  )
  on conflict (property_id, wa_id) do update
    set opted_in = true,
        consent_source = 'staff_recorded',
        consent_text_version = excluded.consent_text_version,
        captured_at = now(),
        opted_out_at = null,
        recorded_by = excluded.recorded_by,
        updated_at = now();

  return jsonb_build_object('status', 'opted_in');
end;
$$;

revoke all on function public.record_whatsapp_contact_consent(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.record_whatsapp_contact_consent(uuid, uuid, text, text)
  to service_role;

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
    property_id, wa_id, opted_in, consent_source, captured_at,
    opted_out_at, recorded_by, updated_at
  ) values (
    p_property_id, p_wa_id, false, 'whatsapp_keyword', null,
    now(), null, now()
  )
  on conflict (property_id, wa_id) do update
    set opted_in = false,
        consent_source = 'whatsapp_keyword',
        opted_out_at = now(),
        recorded_by = null,
        updated_at = now();

  return jsonb_build_object('status', 'opted_out');
end;
$$;

revoke all on function public.opt_out_whatsapp_contact(uuid, text)
  from public, anon, authenticated;
grant execute on function public.opt_out_whatsapp_contact(uuid, text)
  to service_role;
