-- Stage 4 core property, staff, reservation and audit schema.
-- Operational values remain unconfigured; no hotel data is seeded.
create extension if not exists btree_gist with schema extensions;
create extension if not exists pgtap with schema extensions;

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'Africa/Kampala',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete restrict,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.staff_roles (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  role text not null check (role in ('owner','manager','reception','content_editor')),
  created_at timestamptz not null default now(),
  unique (property_id, user_id),
  unique (property_id, id)
);
create index staff_roles_user_property_idx on public.staff_roles(user_id, property_id);

create table public.property_settings (
  property_id uuid primary key references public.properties(id) on delete restrict,
  path1_enabled boolean not null default false,
  pending_blocks_inventory boolean not null default false,
  pending_request_expiry_hours integer check (pending_request_expiry_hours between 1 and 720),
  currency_code text check (currency_code ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.room_types (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  name text not null,
  description text,
  max_guests smallint not null check (max_guests between 1 and 30),
  active boolean not null default false,
  created_at timestamptz not null default now(),
  unique (property_id, id),
  unique (property_id, name)
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  room_type_id uuid not null,
  room_code text not null,
  status text not null default 'out_of_service' check (status in ('active','out_of_service')),
  created_at timestamptz not null default now(),
  unique (property_id, id),
  unique (property_id, room_code),
  foreign key (property_id, room_type_id) references public.room_types(property_id, id) on delete restrict
);

create table public.rate_plans (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  code text not null check (code in ('resident','non_resident','corporate','ngo','government','room_only','bed_and_breakfast','half_board','full_board')),
  name text not null,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  unique (property_id, id),
  unique (property_id, code)
);

create table public.rates (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  room_type_id uuid not null,
  rate_plan_id uuid not null,
  amount numeric(12,2) not null check (amount >= 0),
  currency_code text not null check (currency_code ~ '^[A-Z]{3}$'),
  valid_from date not null,
  valid_to date,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  check (valid_to is null or valid_to > valid_from),
  foreign key (property_id, room_type_id) references public.room_types(property_id, id) on delete restrict,
  foreign key (property_id, rate_plan_id) references public.rate_plans(property_id, id) on delete restrict
);
create index rates_lookup_idx on public.rates(property_id, room_type_id, rate_plan_id, valid_from);

create table public.taxes_fees (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  name text not null,
  kind text not null check (kind in ('tax','service_charge','fee')),
  calculation text not null check (calculation in ('fixed','percentage')),
  amount numeric(12,2) not null check (amount >= 0),
  currency_code text check (currency_code is null or currency_code ~ '^[A-Z]{3}$'),
  mode text not null check (mode in ('inclusive','exclusive')),
  valid_from date,
  valid_to date,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  check (valid_to is null or valid_from is null or valid_to > valid_from),
  unique (property_id, id)
);

create table public.room_blocks (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  room_id uuid not null,
  check_in date not null,
  check_out date not null,
  reason text not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  check (check_out > check_in),
  foreign key (property_id, room_id) references public.rooms(property_id, id) on delete restrict
);
create index room_blocks_property_dates_idx on public.room_blocks(property_id, check_in, check_out);

create table public.guests (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  full_name text not null,
  email text,
  phone_e164 text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (property_id, id),
  check (email is not null or phone_e164 is not null)
);

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  guest_id uuid not null,
  public_reference text not null,
  status text not null default 'pending' check (status in ('pending','confirmed','not_available','cancelled','expired','completed')),
  check_in date not null,
  check_out date not null,
  adults smallint not null default 1 check (adults between 1 and 30),
  children smallint not null default 0 check (children between 0 and 30),
  currency_code text not null check (currency_code ~ '^[A-Z]{3}$'),
  quote_snapshot jsonb not null,
  quote_version text not null,
  guest_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (check_out > check_in),
  unique (property_id, id),
  unique (property_id, public_reference),
  foreign key (property_id, guest_id) references public.guests(property_id, id) on delete restrict
);
create index reservations_property_dates_idx on public.reservations(property_id, check_in, check_out);
create index reservations_property_status_idx on public.reservations(property_id, status, created_at desc);

create table public.stay_allocations (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  reservation_id uuid not null,
  room_id uuid,
  status text not null check (status in ('held','confirmed','cancelled','expired','completed')),
  check_in date not null,
  check_out date not null,
  stay_range daterange generated always as (daterange(check_in, check_out, '[)')) stored,
  hold_expires_at timestamptz,
  created_at timestamptz not null default now(),
  constraint stay_allocations_valid_dates check (check_out > check_in),
  constraint stay_allocations_active_room_required check (status not in ('held','confirmed') or room_id is not null),
  foreign key (property_id, reservation_id) references public.reservations(property_id, id) on delete restrict,
  foreign key (property_id, room_id) references public.rooms(property_id, id) on delete restrict
);
alter table public.stay_allocations
  add constraint stay_allocations_no_overlapping_active_room
  exclude using gist (room_id with =, stay_range with &&)
  where (room_id is not null and status in ('held','confirmed'));
create index stay_allocations_property_dates_idx on public.stay_allocations(property_id, check_in, check_out);

create table public.reservation_events (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  reservation_id uuid not null,
  actor_user_id uuid references auth.users(id) on delete restrict,
  event_type text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  foreign key (property_id, reservation_id) references public.reservations(property_id, id) on delete restrict
);
create index reservation_events_reservation_idx on public.reservation_events(property_id, reservation_id, created_at);

create table public.idempotency_keys (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  operation text not null,
  key_hash text not null,
  response_status integer,
  response_body jsonb,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (property_id, operation, key_hash)
);
create index idempotency_keys_expiry_idx on public.idempotency_keys(expires_at);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  reservation_id uuid not null,
  amount numeric(12,2) not null check (amount >= 0),
  currency_code text not null check (currency_code ~ '^[A-Z]{3}$'),
  recorded_by uuid not null references auth.users(id) on delete restrict,
  note text,
  recorded_at timestamptz not null default now(),
  foreign key (property_id, reservation_id) references public.reservations(property_id, id) on delete restrict
);

create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  kind text not null check (kind in ('contact','event','dining','table')),
  status text not null default 'new' check (status in ('new','in_progress','responded','closed','spam')),
  name text not null,
  email text,
  phone_e164 text,
  message text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  actor_user_id uuid references auth.users(id) on delete restrict,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_property_created_idx on public.audit_logs(property_id, created_at desc);

-- Prevent application roles from mutating append-only event and audit history.
create or replace function public.reject_append_only_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'append-only records cannot be changed';
end;
$$;
create trigger reservation_events_append_only
before update or delete on public.reservation_events
for each row execute function public.reject_append_only_mutation();
create trigger audit_logs_append_only
before update or delete on public.audit_logs
for each row execute function public.reject_append_only_mutation();

-- RLS is enabled everywhere. No anon policies exist. Operational writes are
-- intentionally server-mediated; only staff SELECT and own-profile access exist.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'properties','profiles','staff_roles','property_settings','room_types','rooms',
    'rate_plans','rates','taxes_fees','room_blocks','guests','reservations','stay_allocations',
    'reservation_events','idempotency_keys','payments','enquiries','audit_logs'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
  end loop;
end;
$$;

create policy profiles_select_self on public.profiles
for select to authenticated using (user_id = (select auth.uid()));

create policy staff_roles_select_self on public.staff_roles
for select to authenticated using (user_id = (select auth.uid()));

create policy properties_select_staff on public.properties
for select to authenticated using (
  exists (select 1 from public.staff_roles sr
    where sr.property_id = properties.id and sr.user_id = (select auth.uid()))
);

create policy property_settings_select_staff on public.property_settings
for select to authenticated using (
  exists (select 1 from public.staff_roles sr
    where sr.property_id = property_settings.property_id and sr.user_id = (select auth.uid()))
);

create policy room_types_select_staff on public.room_types
for select to authenticated using (
  exists (select 1 from public.staff_roles sr
    where sr.property_id = room_types.property_id and sr.user_id = (select auth.uid()))
);
create policy rooms_select_staff on public.rooms
for select to authenticated using (
  exists (select 1 from public.staff_roles sr
    where sr.property_id = rooms.property_id and sr.user_id = (select auth.uid()))
);
create policy rate_plans_select_staff on public.rate_plans
for select to authenticated using (
  exists (select 1 from public.staff_roles sr
    where sr.property_id = rate_plans.property_id and sr.user_id = (select auth.uid()))
);
create policy rates_select_staff on public.rates
for select to authenticated using (
  exists (select 1 from public.staff_roles sr
    where sr.property_id = rates.property_id and sr.user_id = (select auth.uid()))
);
create policy taxes_fees_select_staff on public.taxes_fees
for select to authenticated using (
  exists (select 1 from public.staff_roles sr
    where sr.property_id = taxes_fees.property_id and sr.user_id = (select auth.uid()))
);

create policy room_blocks_select_staff on public.room_blocks
for select to authenticated using (
  exists (select 1 from public.staff_roles sr
    where sr.property_id = room_blocks.property_id and sr.user_id = (select auth.uid()))
);
create policy guests_select_staff on public.guests
for select to authenticated using (
  exists (select 1 from public.staff_roles sr
    where sr.property_id = guests.property_id and sr.user_id = (select auth.uid()))
);
create policy reservations_select_staff on public.reservations
for select to authenticated using (
  exists (select 1 from public.staff_roles sr
    where sr.property_id = reservations.property_id and sr.user_id = (select auth.uid()))
);
create policy stay_allocations_select_staff on public.stay_allocations
for select to authenticated using (
  exists (select 1 from public.staff_roles sr
    where sr.property_id = stay_allocations.property_id and sr.user_id = (select auth.uid()))
);
create policy reservation_events_select_staff on public.reservation_events
for select to authenticated using (
  exists (select 1 from public.staff_roles sr
    where sr.property_id = reservation_events.property_id and sr.user_id = (select auth.uid()))
);
create policy payments_select_staff on public.payments
for select to authenticated using (
  exists (select 1 from public.staff_roles sr
    where sr.property_id = payments.property_id and sr.user_id = (select auth.uid()))
);
create policy enquiries_select_staff on public.enquiries
for select to authenticated using (
  exists (select 1 from public.staff_roles sr
    where sr.property_id = enquiries.property_id and sr.user_id = (select auth.uid()))
);
create policy audit_logs_select_owner_manager on public.audit_logs
for select to authenticated using (
  exists (select 1 from public.staff_roles sr
    where sr.property_id = audit_logs.property_id
      and sr.user_id = (select auth.uid()) and sr.role in ('owner','manager'))
);

-- Revoke default broad access; RLS policies alone are not a grant model.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.staff_roles, public.properties,
  public.property_settings, public.room_types, public.rooms, public.rate_plans,
  public.rates, public.taxes_fees, public.room_blocks, public.guests, public.reservations,
  public.stay_allocations, public.reservation_events, public.payments,
  public.enquiries, public.audit_logs to authenticated;
grant usage on schema public to authenticated;
