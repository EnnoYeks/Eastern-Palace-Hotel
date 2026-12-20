-- Complete a Google Calendar OAuth handshake atomically: persist the
-- encrypted refresh-token envelope, mark the verified connection and audit it.
-- No plaintext credential is accepted by this database function.

create or replace function public.complete_google_calendar_connection(
  p_property_id uuid,
  p_actor_user_id uuid,
  p_account_email text,
  p_calendar_id text,
  p_scopes text[],
  p_ciphertext_base64 text,
  p_iv_base64 text,
  p_auth_tag_base64 text,
  p_key_version smallint
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_property_id is null
    or p_actor_user_id is null
    or p_account_email is null
    or length(p_account_email) > 254
    or p_account_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    or p_calendar_id is null
    or length(p_calendar_id) < 1
    or length(p_calendar_id) > 255
    or p_scopes is null
    or not ('https://www.googleapis.com/auth/calendar.events.owned' = any(p_scopes))
    or p_ciphertext_base64 is null
    or p_ciphertext_base64 !~ '^[A-Za-z0-9+/]+={0,2}$'
    or p_iv_base64 is null
    or p_iv_base64 !~ '^[A-Za-z0-9+/]{16}$'
    or p_auth_tag_base64 is null
    or p_auth_tag_base64 !~ '^[A-Za-z0-9+/]{22}==$'
    or p_key_version is distinct from 1
  then
    return jsonb_build_object('error', 'invalid_connection');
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

  insert into public.integration_secrets (
    property_id,
    provider_key,
    ciphertext_base64,
    iv_base64,
    auth_tag_base64,
    key_version,
    updated_at
  ) values (
    p_property_id,
    'google_calendar',
    p_ciphertext_base64,
    p_iv_base64,
    p_auth_tag_base64,
    p_key_version,
    now()
  )
  on conflict (property_id, provider_key) do update
    set ciphertext_base64 = excluded.ciphertext_base64,
        iv_base64 = excluded.iv_base64,
        auth_tag_base64 = excluded.auth_tag_base64,
        key_version = excluded.key_version,
        updated_at = now();

  insert into public.integration_connections (
    property_id,
    provider_key,
    status,
    account_label,
    external_account_ref,
    granted_scopes,
    connected_by,
    connected_at,
    last_verified_at,
    last_error_code,
    sync_enabled,
    updated_at
  ) values (
    p_property_id,
    'google_calendar',
    'connected',
    lower(p_account_email),
    p_calendar_id,
    p_scopes,
    p_actor_user_id,
    now(),
    now(),
    null,
    false,
    now()
  )
  on conflict (property_id, provider_key) do update
    set status = 'connected',
        account_label = excluded.account_label,
        external_account_ref = excluded.external_account_ref,
        granted_scopes = excluded.granted_scopes,
        connected_by = excluded.connected_by,
        connected_at = excluded.connected_at,
        last_verified_at = excluded.last_verified_at,
        last_error_code = null,
        sync_enabled = false,
        updated_at = now();

  insert into public.integration_audit_events (
    property_id, actor_user_id, provider_key, action, outcome, metadata
  ) values (
    p_property_id,
    p_actor_user_id,
    'google_calendar',
    'connection_verified',
    'success',
    jsonb_build_object('scope_count', cardinality(p_scopes))
  );

  return jsonb_build_object('status', 'connected');
end;
$$;

revoke all on function public.complete_google_calendar_connection(
  uuid, uuid, text, text, text[], text, text, text, smallint
) from public, anon, authenticated;
grant execute on function public.complete_google_calendar_connection(
  uuid, uuid, text, text, text[], text, text, text, smallint
) to service_role;

-- Ensure disconnect removes the encrypted refresh token as well as the
-- registry metadata. Disabling stops projection without destroying credentials.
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
    or p_action not in ('disable', 'disconnect')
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

  return jsonb_build_object('status', v_next_status);
end;
$$;

revoke all on function public.manage_integration_connection(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.manage_integration_connection(uuid, uuid, text, text)
  to service_role;
