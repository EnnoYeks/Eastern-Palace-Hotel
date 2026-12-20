-- Owner/manager control of Google Calendar projection. Provider connection and
-- calendar sync remain separate switches; enabling sync requires a stored
-- encrypted refresh-token envelope and is audited atomically.
create or replace function public.manage_integration_connection(
  p_property_id uuid,
  p_actor_user_id uuid,
  p_provider_key text,
  p_action text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_connection public.integration_connections%rowtype;
  v_audit_action text;
  v_next_status text;
begin
  if p_property_id is null
    or p_actor_user_id is null
    or p_provider_key is null
    or p_action is null
    or p_provider_key not in ('email', 'whatsapp', 'google_calendar')
    or p_action not in ('disable', 'disconnect', 'enable_sync', 'disable_sync')
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  if not exists (
    select 1
    from public.staff_roles sr
    where sr.property_id = p_property_id
      and sr.user_id = p_actor_user_id
      and sr.role in ('owner', 'manager')
  ) then
    return jsonb_build_object('error', 'forbidden');
  end if;

  select c.* into v_connection
  from public.integration_connections c
  where c.property_id = p_property_id
    and c.provider_key = p_provider_key
  for update;

  if not found then
    return jsonb_build_object('error', 'not_connected');
  end if;

  if p_action in ('enable_sync', 'disable_sync') then
    if p_provider_key <> 'google_calendar'
      or v_connection.status <> 'connected'
    then
      return jsonb_build_object('error', 'not_connected');
    end if;

    if p_action = 'enable_sync' then
      if not exists (
        select 1
        from public.integration_secrets s
        where s.property_id = p_property_id
          and s.provider_key = 'google_calendar'
      ) then
        return jsonb_build_object('error', 'credential_missing');
      end if;
      if v_connection.sync_enabled then
        return jsonb_build_object(
          'status', 'connected',
          'sync_enabled', true
        );
      end if;
    elsif not v_connection.sync_enabled then
      return jsonb_build_object(
        'status', 'connected',
        'sync_enabled', false
      );
    end if;

    update public.integration_connections
    set sync_enabled = (p_action = 'enable_sync'),
        updated_at = now()
    where id = v_connection.id;

    insert into public.integration_audit_events (
      property_id, actor_user_id, provider_key, action, outcome, metadata
    ) values (
      p_property_id,
      p_actor_user_id,
      'google_calendar',
      'settings_changed',
      'success',
      jsonb_build_object('sync_enabled', p_action = 'enable_sync')
    );

    return jsonb_build_object(
      'status', 'connected',
      'sync_enabled', p_action = 'enable_sync'
    );
  end if;

  if p_action = 'disable' then
    if v_connection.status <> 'connected' then
      return jsonb_build_object('error', 'not_connected');
    end if;

    v_next_status := 'disabled';
    v_audit_action := 'connection_disabled';

    update public.integration_connections
    set status = v_next_status,
        sync_enabled = false,
        updated_at = now()
    where id = v_connection.id;
  else
    if v_connection.status = 'not_connected' then
      return jsonb_build_object('error', 'not_connected');
    end if;

    v_next_status := 'not_connected';
    v_audit_action := 'connection_disconnected';

    update public.integration_connections
    set status = v_next_status,
        account_label = null,
        external_account_ref = null,
        granted_scopes = '{}',
        connected_by = null,
        connected_at = null,
        last_verified_at = null,
        last_error_code = null,
        sync_enabled = false,
        updated_at = now()
    where id = v_connection.id;

    delete from public.integration_secrets
    where property_id = p_property_id
      and provider_key = p_provider_key;
  end if;

  insert into public.integration_audit_events (
    property_id, actor_user_id, provider_key, action, outcome, metadata
  ) values (
    p_property_id,
    p_actor_user_id,
    p_provider_key,
    v_audit_action,
    'success',
    jsonb_build_object('previous_status', v_connection.status)
  );

  return jsonb_build_object(
    'status', v_next_status,
    'sync_enabled', false
  );
end;
$$;

revoke all on function public.manage_integration_connection(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.manage_integration_connection(uuid, uuid, text, text)
  to service_role;
