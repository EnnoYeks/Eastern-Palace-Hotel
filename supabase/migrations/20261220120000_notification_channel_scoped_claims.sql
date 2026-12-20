-- Restrict notification claims to explicitly enabled channels.
-- This prevents a worker configured for one provider from leasing deliveries
-- belonging to disabled providers.

drop function public.claim_notification_deliveries(integer);

create function public.claim_notification_deliveries(
  p_limit integer default 20,
  p_channels text[] default null
)
returns setof public.notification_deliveries
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_limit is null or p_limit < 1 or p_limit > 50 then
    raise exception 'p_limit must be between 1 and 50';
  end if;

  if p_channels is null
    or cardinality(p_channels) < 1
    or cardinality(p_channels) > 3
    or cardinality(p_channels) <> (
      select count(distinct channel)::integer
      from unnest(p_channels) as selected(channel)
    )
    or exists (
      select 1
      from unnest(p_channels) as selected(channel)
      where selected.channel not in ('email', 'whatsapp', 'staff')
    )
  then
    raise exception 'p_channels must contain unique supported channels';
  end if;

  update public.notification_deliveries
    set status = 'dead',
        locked_at = null,
        lock_token = null,
        last_error_code = 'worker_lease_expired',
        updated_at = now()
    where status = 'processing'
      and channel = any(p_channels)
      and locked_at < now() - interval '2 minutes'
      and attempts >= max_attempts;

  return query
  with candidates as (
    select d.id
    from public.notification_deliveries d
    where d.channel = any(p_channels)
      and (
        (d.status in ('queued', 'retry') and d.next_attempt_at <= now())
        or (d.status = 'processing' and d.locked_at < now() - interval '2 minutes')
      )
      and d.attempts < d.max_attempts
    order by d.next_attempt_at, d.created_at
    for update skip locked
    limit p_limit
  )
  update public.notification_deliveries d
    set status = 'processing',
        attempts = d.attempts + 1,
        locked_at = now(),
        lock_token = gen_random_uuid(),
        updated_at = now()
    from candidates c
    where d.id = c.id
    returning d.*;
end;
$$;

revoke all on function public.claim_notification_deliveries(integer, text[])
  from public, anon, authenticated;
grant execute on function public.claim_notification_deliveries(integer, text[])
  to service_role;
