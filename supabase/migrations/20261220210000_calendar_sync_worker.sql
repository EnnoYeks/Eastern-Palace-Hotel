-- Record terminal Google Calendar authorization/configuration failures
-- without exposing provider responses or guest data.
create or replace function public.mark_google_calendar_connection_error(
  p_property_id uuid,
  p_error_code text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_property_id is null
    or p_error_code is null
    or p_error_code not in (
      'reauthorization_required',
      'credential_missing',
      'provider_rejected'
    )
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  update public.integration_connections
  set status = 'error',
      sync_enabled = false,
      last_error_code = p_error_code,
      updated_at = now()
  where property_id = p_property_id
    and provider_key = 'google_calendar'
    and status = 'connected';

  if not found then
    return jsonb_build_object('error', 'not_connected');
  end if;

  insert into public.integration_audit_events (
    property_id, actor_user_id, provider_key, action, outcome,
    safe_error_code, metadata
  ) values (
    p_property_id,
    null,
    'google_calendar',
    'connection_failed',
    'failed',
    p_error_code,
    jsonb_build_object('source', 'calendar_sync_worker')
  );

  return jsonb_build_object('status', 'error');
end;
$$;

revoke all on function public.mark_google_calendar_connection_error(uuid, text)
  from public, anon, authenticated;
grant execute on function public.mark_google_calendar_connection_error(uuid, text)
  to service_role;
