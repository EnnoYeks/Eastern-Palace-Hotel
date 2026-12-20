-- Synchronize registered template status only from a successful Meta WABA read.
-- This service-only RPC never accepts approval decisions from a browser payload.

create or replace function public.sync_whatsapp_template_status(
  p_property_id uuid,
  p_actor_user_id uuid,
  p_template_name text,
  p_language_code text,
  p_meta_template_id text,
  p_status text,
  p_category text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_template public.whatsapp_templates%rowtype;
begin
  if p_property_id is null
    or p_actor_user_id is null
    or p_template_name is null
    or p_template_name !~ '^[a-z][a-z0-9_]{2,511}$'
    or p_language_code is null
    or p_language_code !~ '^[a-z]{2,3}(_[A-Z]{2})?$'
    or p_status is null
    or p_status not in ('pending_review', 'approved', 'rejected', 'paused')
    or p_category is null
    or p_category not in ('utility', 'authentication', 'marketing')
    or (p_status = 'approved' and (
      p_meta_template_id is null or p_meta_template_id !~ '^[0-9]{1,40}$'
    ))
    or (p_status <> 'approved' and p_meta_template_id is not null
      and p_meta_template_id !~ '^[0-9]{1,40}$')
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  if not exists (
    select 1 from public.staff_roles sr
    where sr.property_id = p_property_id
      and sr.user_id = p_actor_user_id
      and sr.role in ('owner', 'manager')
  ) then
    return jsonb_build_object('error', 'forbidden');
  end if;

  update public.whatsapp_templates wt
    set status = p_status,
        category = p_category,
        meta_template_id = case when p_status = 'approved' then p_meta_template_id else null end,
        verified_at = case when p_status = 'approved' then now() else null end,
        updated_at = now()
    where wt.property_id = p_property_id
      and wt.template_name = p_template_name
      and wt.language_code = p_language_code
  returning * into v_template;

  if not found then
    return jsonb_build_object('error', 'template_not_found');
  end if;

  insert into public.integration_audit_events (
    property_id, actor_user_id, provider_key, action, outcome, metadata
  ) values (
    p_property_id, p_actor_user_id, 'whatsapp', 'settings_changed', 'success',
    jsonb_build_object(
      'template_name', v_template.template_name,
      'language_code', v_template.language_code,
      'status', v_template.status,
      'source', 'meta_verified'
    )
  );

  return jsonb_build_object(
    'status', 'synced',
    'template_status', v_template.status
  );
end;
$$;

revoke all on function public.sync_whatsapp_template_status(uuid,uuid,text,text,text,text,text)
  from public, anon, authenticated;
grant execute on function public.sync_whatsapp_template_status(uuid,uuid,text,text,text,text,text)
  to service_role;
