-- Owner-controlled WhatsApp outbound kill switch.
-- A row is created only by an owner/manager action; default is disabled.

create table public.whatsapp_delivery_controls (
  property_id uuid primary key references public.properties(id) on delete restrict,
  enabled boolean not null default false,
  last_changed_by uuid references auth.users(id) on delete restrict,
  updated_at timestamptz not null default now()
);

alter table public.whatsapp_delivery_controls enable row level security;
revoke all on public.whatsapp_delivery_controls from anon, authenticated;
grant all on public.whatsapp_delivery_controls to service_role;

create or replace function public.manage_whatsapp_outbound_delivery(
  p_property_id uuid,
  p_actor_user_id uuid,
  p_action text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_enabled boolean;
begin
  if p_property_id is null or p_actor_user_id is null
    or p_action is null or p_action not in ('enable', 'disable')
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

  if p_action = 'enable' then
    if not exists (
      select 1 from public.integration_connections c
      where c.property_id = p_property_id
        and c.provider_key = 'whatsapp'
        and c.status = 'connected'
        and c.external_account_ref is not null
        and c.business_account_ref is not null
    ) or not exists (
      select 1 from public.integration_secrets s
      where s.property_id = p_property_id
        and s.provider_key = 'whatsapp'
    ) or not exists (
      select 1 from public.whatsapp_templates t
      where t.property_id = p_property_id
        and t.status = 'approved'
        and t.category = 'utility'
        and t.parameter_count = 0
        and t.meta_template_id is not null
        and t.verified_at is not null
    ) then
      return jsonb_build_object('error', 'not_ready');
    end if;
  end if;

  v_enabled := p_action = 'enable';
  insert into public.whatsapp_delivery_controls (
    property_id, enabled, last_changed_by, updated_at
  ) values (
    p_property_id, v_enabled, p_actor_user_id, now()
  )
  on conflict (property_id) do update
    set enabled = excluded.enabled,
        last_changed_by = excluded.last_changed_by,
        updated_at = now();

  insert into public.integration_audit_events (
    property_id, actor_user_id, provider_key, action, outcome, metadata
  ) values (
    p_property_id, p_actor_user_id, 'whatsapp', 'settings_changed', 'success',
    jsonb_build_object('outbound_enabled', v_enabled)
  );

  return jsonb_build_object('status', 'updated', 'enabled', v_enabled);
end;
$$;

revoke all on function public.manage_whatsapp_outbound_delivery(uuid,uuid,text)
  from public, anon, authenticated;
grant execute on function public.manage_whatsapp_outbound_delivery(uuid,uuid,text)
  to service_role;
