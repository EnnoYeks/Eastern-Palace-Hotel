-- Rate-limit private guest status lookups by a keyed IP fingerprint.
-- The raw client IP is never persisted and the server-only function is not callable by clients.

create table public.guest_status_rate_limits (
  property_id uuid not null references public.properties(id) on delete cascade,
  ip_hash text not null,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0 check (request_count >= 0),
  primary key (property_id, ip_hash)
);

alter table public.guest_status_rate_limits enable row level security;
revoke all on public.guest_status_rate_limits from anon, authenticated;

create or replace function public.consume_guest_status_rate_limit(
  p_property_id uuid,
  p_ip_hash text
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_request_count integer;
begin
  if p_property_id is null
    or p_ip_hash is null
    or p_ip_hash !~ '^[a-f0-9]{64}$'
  then
    return false;
  end if;

  delete from public.guest_status_rate_limits
    where property_id = p_property_id
      and window_started_at <= now() - interval '1 day';

  insert into public.guest_status_rate_limits (
    property_id, ip_hash, window_started_at, request_count
  ) values (
    p_property_id, p_ip_hash, now(), 1
  )
  on conflict (property_id, ip_hash) do update
    set window_started_at = case
          when public.guest_status_rate_limits.window_started_at
            <= now() - interval '15 minutes' then now()
          else public.guest_status_rate_limits.window_started_at
        end,
        request_count = case
          when public.guest_status_rate_limits.window_started_at
            <= now() - interval '15 minutes' then 1
          else public.guest_status_rate_limits.request_count + 1
        end
  returning request_count into v_request_count;

  return v_request_count <= 20;
end;
$$;

revoke all on function public.consume_guest_status_rate_limit(uuid, text)
  from public, anon, authenticated;
grant execute on function public.consume_guest_status_rate_limit(uuid, text)
  to service_role;
