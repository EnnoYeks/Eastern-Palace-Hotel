-- Read-only, property-scoped calendar queue health for the management UI.
create or replace function public.get_calendar_sync_health(
  p_property_id uuid,
  p_actor_user_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_connection_status text := 'not_connected';
  v_sync_enabled boolean := false;
begin
  if p_property_id is null or p_actor_user_id is null then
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

  select c.status, c.sync_enabled
    into v_connection_status, v_sync_enabled
  from public.integration_connections c
  where c.property_id = p_property_id
    and c.provider_key = 'google_calendar';

  return jsonb_build_object(
    'connection_status', coalesce(v_connection_status, 'not_connected'),
    'sync_enabled', coalesce(v_sync_enabled, false),
    'queue', jsonb_build_object(
      'queued', (
        select count(*) from public.calendar_sync_items
        where property_id = p_property_id and status = 'queued'
      ),
      'processing', (
        select count(*) from public.calendar_sync_items
        where property_id = p_property_id and status = 'processing'
      ),
      'retry', (
        select count(*) from public.calendar_sync_items
        where property_id = p_property_id and status = 'retry'
      ),
      'synced', (
        select count(*) from public.calendar_sync_items
        where property_id = p_property_id and status = 'synced'
      ),
      'cancelled', (
        select count(*) from public.calendar_sync_items
        where property_id = p_property_id and status = 'cancelled'
      ),
      'dead', (
        select count(*) from public.calendar_sync_items
        where property_id = p_property_id and status = 'dead'
      ),
      'total', (
        select count(*) from public.calendar_sync_items
        where property_id = p_property_id
      )
    ),
    'last_synced_at', (
      select max(synced_at) from public.calendar_sync_items
      where property_id = p_property_id and status = 'synced'
    ),
    'oldest_pending_at', (
      select min(created_at) from public.calendar_sync_items
      where property_id = p_property_id
        and status in ('queued', 'retry', 'processing')
    ),
    'last_error_code', (
      select last_error_code from public.calendar_sync_items
      where property_id = p_property_id
        and last_error_code is not null
      order by updated_at desc
      limit 1
    )
  );
end;
$$;

revoke all on function public.get_calendar_sync_health(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.get_calendar_sync_health(uuid, uuid)
  to service_role;

-- Retry only terminal items after a verified owner/manager has restored the
-- connection and explicitly enabled sync. Requeue and audit are atomic.
create or replace function public.requeue_dead_calendar_sync_items(
  p_property_id uuid,
  p_actor_user_id uuid,
  p_limit integer default 10
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer := 0;
begin
  if p_property_id is null
    or p_actor_user_id is null
    or p_limit is null
    or p_limit < 1
    or p_limit > 50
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

  if not exists (
    select 1
    from public.integration_connections c
    where c.property_id = p_property_id
      and c.provider_key = 'google_calendar'
      and c.status = 'connected'
      and c.sync_enabled = true
  ) then
    return jsonb_build_object('error', 'sync_not_enabled');
  end if;

  with candidates as (
    select si.id
    from public.calendar_sync_items si
    where si.property_id = p_property_id
      and si.provider_key = 'google_calendar'
      and si.status = 'dead'
    order by si.updated_at
    for update skip locked
    limit p_limit
  )
  update public.calendar_sync_items si
  set status = 'queued',
      attempts = 0,
      next_attempt_at = now(),
      locked_at = null,
      lock_token = null,
      last_error_code = null,
      synced_at = null,
      updated_at = now()
  from candidates c
  where si.id = c.id;

  get diagnostics v_count = row_count;

  if v_count > 0 then
    insert into public.integration_audit_events (
      property_id, actor_user_id, provider_key, action, outcome, metadata
    ) values (
      p_property_id,
      p_actor_user_id,
      'google_calendar',
      'settings_changed',
      'success',
      jsonb_build_object(
        'calendar_sync_requeued', v_count
      )
    );
  end if;

  return jsonb_build_object('requeued', v_count);
end;
$$;

revoke all on function public.requeue_dead_calendar_sync_items(uuid, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.requeue_dead_calendar_sync_items(uuid, uuid, integer)
  to service_role;
