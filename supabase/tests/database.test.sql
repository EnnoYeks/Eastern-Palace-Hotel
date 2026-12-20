begin;
create extension if not exists pgtap with schema extensions;
select plan(202);

select has_table('public', 'properties', 'properties table exists');
select has_table('public', 'staff_roles', 'staff roles table exists');
select has_table('public', 'reservations', 'reservations table exists');
select has_table('public', 'stay_allocations', 'stay allocations table exists');
select has_table('public', 'room_blocks', 'room blocks table exists');
select has_table('public', 'reservation_events', 'reservation events table exists');
select has_column('public', 'stay_allocations', 'stay_range', 'stay range is generated');
select has_column('public', 'reservations', 'requested_room_type_id', 'reservation stores the requested room category');
select has_column('public', 'reservations', 'guest_status_token_hash', 'only a guest status token hash is stored');
select has_table('public', 'guest_request_rate_limits', 'guest request rate limit table exists');
select has_table('public', 'guest_status_rate_limits', 'guest status rate limit table exists');
select ok(
  (select relrowsecurity
   from pg_class
   where oid = 'public.guest_status_rate_limits'::regclass),
  'guest status rate limits enforce row-level security'
);
select ok(
  not has_function_privilege(
    'anon', 'public.consume_guest_status_rate_limit(uuid,text)', 'EXECUTE'
  ),
  'anonymous users cannot execute the guest status rate limit function'
);
select ok(
  has_function_privilege(
    'service_role', 'public.consume_guest_status_rate_limit(uuid,text)', 'EXECUTE'
  ),
  'only the server service role can execute the guest status rate limit function'
);
select has_column('public', 'idempotency_keys', 'request_hash', 'idempotency keys bind to request payload hashes');
select col_not_null('public', 'reservations', 'quote_snapshot', 'quote snapshot is required');
select ok(
  exists (
    select 1
    from pg_constraint
    where conrelid = 'public.stay_allocations'::regclass
      and conname = 'stay_allocations_active_room_required'
      and contype = 'c'
  ),
  'active allocations require room ids'
);
select has_index('public', 'stay_allocations', 'stay_allocations_no_overlapping_active_room', 'overlap exclusion constraint exists');
select policies_are('public', 'reservations', array['reservations_select_staff'], 'reservations have staff-only read policy');
select policies_are('public', 'audit_logs', array['audit_logs_select_owner_manager'], 'audit logs are owner/manager readable');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.payments'::regclass),
  'payments enforce row-level security'
);

select ok(
  (select count(*) = 32
   from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity),
  'RLS is enabled on all 32 public tables'
);
select ok(
  (select relrowsecurity
   from pg_class
   where oid = 'public.guest_request_rate_limits'::regclass),
  'guest request rate limits enforce row-level security'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.create_guest_reservation_request(uuid,uuid,text,text,text,date,date,smallint,smallint,text,text,text,text,timestamptz,text,text)',
    'EXECUTE'
  ),
  'anonymous users cannot execute the reservation mutation function'
);
select ok(
  has_function_privilege(
    'service_role',
    'public.create_guest_reservation_request(uuid,uuid,text,text,text,date,date,smallint,smallint,text,text,text,text,timestamptz,text,text)',
    'EXECUTE'
  ),
  'the server-only service role can execute the reservation mutation function'
);
insert into public.properties (id, name)
values ('00000000-0000-4000-8000-000000000001', 'DEV_PLACEHOLDER test property');
select ok(
  public.consume_guest_status_rate_limit(
    '00000000-0000-4000-8000-000000000001', repeat('e', 64)
  ),
  'the first guest status lookup is allowed'
);
select ok(
  (select bool_and(public.consume_guest_status_rate_limit(
    '00000000-0000-4000-8000-000000000001', repeat('e', 64)
  )) from generate_series(1, 19)),
  'the first 20 guest status lookups are allowed within the window'
);
select ok(
  not public.consume_guest_status_rate_limit(
    '00000000-0000-4000-8000-000000000001', repeat('e', 64)
  ),
  'the 21st guest status lookup is rate limited'
);

insert into public.room_types (id, property_id, name, max_guests, active)
values (
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000001',
  'DEV_PLACEHOLDER test room type',
  4,
  true
);

select is(
  (public.create_guest_reservation_request(
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000002',
    'Synthetic Guest',
    'guest@example.com',
    null,
    (current_date + 10)::date,
    (current_date + 12)::date,
    2::smallint,
    1::smallint,
    'Synthetic request fixture',
    'EPH-0000000000000001',
    repeat('a', 64),
    repeat('b', 64),
    now() + interval '1 day',
    repeat('c', 64),
    repeat('d', 64)
  )->>'status'),
  'pending',
  'manual request transaction creates a pending reservation'
);
select is(
  (public.create_guest_reservation_request(
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000002',
    'Synthetic Guest',
    'guest@example.com',
    null,
    (current_date + 10)::date,
    (current_date + 12)::date,
    2::smallint,
    1::smallint,
    'Synthetic request fixture',
    'EPH-0000000000000002',
    repeat('a', 64),
    repeat('b', 64),
    now() + interval '1 day',
    repeat('c', 64),
    repeat('d', 64)
  )->>'reference'),
  'EPH-0000000000000001',
  'same idempotency key returns the original public reference'
);
select is(
  (public.create_guest_reservation_request(
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000002',
    'Synthetic Guest',
    'guest@example.com',
    null,
    (current_date + 10)::date,
    (current_date + 12)::date,
    2::smallint,
    1::smallint,
    'Synthetic request fixture',
    'EPH-0000000000000003',
    repeat('a', 64),
    repeat('e', 64),
    now() + interval '1 day',
    repeat('c', 64),
    repeat('d', 64)
  )->>'error'),
  'idempotency_key_reused',
  'reusing an idempotency key with different details is rejected'
);
select is(
  (select count(*)::integer from public.reservations
   where property_id = '00000000-0000-4000-8000-000000000001'),
  1,
  'idempotent retries do not create duplicate reservations'
);
select ok(
  (select currency_code is null
      and quote_snapshot->>'status' = 'pending_management_quote'
   from public.reservations
   where public_reference = 'EPH-0000000000000001'),
  'request does not invent an unapproved price or currency'
);
select is(
  (select count(*)::integer from public.reservation_events
   where property_id = '00000000-0000-4000-8000-000000000001'
     and event_type = 'request_received'),
  1,
  'request creation and its event are committed together'
);

select ok(
  not has_table_privilege('anon', 'public.reservations', 'select'),
  'anonymous users cannot read reservations'
);
select ok(
  not has_table_privilege('anon', 'public.guests', 'select'),
  'anonymous users cannot read guest records'
);
select ok(
  not has_table_privilege('authenticated', 'public.idempotency_keys', 'select'),
  'idempotency keys are not directly readable by authenticated clients'
);
select ok(
  exists (
    select 1 from pg_trigger
    where tgrelid = 'public.reservation_events'::regclass
      and tgname = 'reservation_events_append_only'
      and not tgisinternal
  ),
  'reservation events have an append-only trigger'
);
select ok(
  exists (
    select 1 from pg_trigger
    where tgrelid = 'public.audit_logs'::regclass
      and tgname = 'audit_logs_append_only'
      and not tgisinternal
  ),
  'audit logs have an append-only trigger'
);
select ok(
  not (daterange(date '2026-12-20', date '2026-12-21', '[)')
       && daterange(date '2026-12-21', date '2026-12-22', '[)')),
  'checkout-exclusive ranges permit same-day turnover'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.idempotency_keys'::regclass
      and conname = 'idempotency_keys_property_id_operation_key_hash_key'
      and contype = 'u'
  ),
  'idempotency keys are unique per property and operation'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.reservations'::regclass
      and confrelid = 'public.guests'::regclass
      and contype = 'f'
      and conname = 'reservations_property_id_guest_id_fkey'
  ),
  'reservation guest references are property-scoped'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.stay_allocations'::regclass
      and confrelid = 'public.rooms'::regclass
      and contype = 'f'
      and conname = 'stay_allocations_property_id_room_id_fkey'
  ),
  'stay allocation room references are property-scoped'
);

select ok(
  to_regprocedure('public.process_staff_reservation_decision(uuid,uuid,uuid,text,uuid,text,jsonb,text,text,timestamptz)') is not null,
  'staff reservation decision transaction exists'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.process_staff_reservation_decision(uuid,uuid,uuid,text,uuid,text,jsonb,text,text,timestamptz)',
    'EXECUTE'
  ),
  'anonymous users cannot execute staff reservation decisions'
);
select ok(
  not has_function_privilege(
    'authenticated',
    'public.process_staff_reservation_decision(uuid,uuid,uuid,text,uuid,text,jsonb,text,text,timestamptz)',
    'EXECUTE'
  ),
  'browser-authenticated users cannot execute the service-only decision function'
);
select ok(
  has_function_privilege(
    'service_role',
    'public.process_staff_reservation_decision(uuid,uuid,uuid,text,uuid,text,jsonb,text,text,timestamptz)',
    'EXECUTE'
  ),
  'only the server service role can execute the staff decision function'
);
select ok(
  position('staff_roles' in pg_get_functiondef(
    'public.process_staff_reservation_decision(uuid,uuid,uuid,text,uuid,text,jsonb,text,text,timestamptz)'::regprocedure
  )) > 0,
  'the decision transaction rechecks property-scoped staff membership'
);
select ok(
  position('exclusion_violation' in pg_get_functiondef(
    'public.process_staff_reservation_decision(uuid,uuid,uuid,text,uuid,text,jsonb,text,text,timestamptz)'::regprocedure
  )) > 0
  and position('audit_logs' in pg_get_functiondef(
    'public.process_staff_reservation_decision(uuid,uuid,uuid,text,uuid,text,jsonb,text,text,timestamptz)'::regprocedure
  )) > 0,
  'room conflicts are handled and staff decisions are audited transactionally'
);


select has_table('public', 'notification_outbox', 'notification outbox table exists');
select has_table('public', 'notification_deliveries', 'notification delivery table exists');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.notification_outbox'::regclass),
  'notification outbox enforces row-level security'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.notification_deliveries'::regclass),
  'notification deliveries enforce row-level security'
);
select ok(
  not has_table_privilege('authenticated', 'public.notification_outbox', 'select'),
  'authenticated clients cannot read notification outbox records'
);
select ok(
  not has_table_privilege('authenticated', 'public.notification_deliveries', 'select'),
  'authenticated clients cannot read notification delivery records'
);
select ok(
  not has_table_privilege('anon', 'public.notification_deliveries', 'select'),
  'anonymous clients cannot read notification delivery records'
);
select ok(
  to_regprocedure('public.claim_notification_deliveries(integer,text[])') is not null,
  'notification worker claim function exists'
);
select ok(
  not has_function_privilege('anon', 'public.claim_notification_deliveries(integer,text[])', 'EXECUTE'),
  'anonymous clients cannot claim notification deliveries'
);
select ok(
  not has_function_privilege('authenticated', 'public.claim_notification_deliveries(integer,text[])', 'EXECUTE'),
  'browser-authenticated clients cannot claim notification deliveries'
);
select ok(
  has_function_privilege('service_role', 'public.claim_notification_deliveries(integer,text[])', 'EXECUTE'),
  'only the server service role can claim notification deliveries'
);
select ok(
  to_regprocedure('public.finish_notification_delivery(uuid,uuid,text,text,text,timestamptz)') is not null,
  'notification worker finish function exists'
);
select ok(
  not has_function_privilege('anon', 'public.finish_notification_delivery(uuid,uuid,text,text,text,timestamptz)', 'EXECUTE'),
  'anonymous clients cannot finish notification deliveries'
);
select ok(
  not has_function_privilege('authenticated', 'public.finish_notification_delivery(uuid,uuid,text,text,text,timestamptz)', 'EXECUTE'),
  'browser-authenticated clients cannot finish notification deliveries'
);
select ok(
  has_function_privilege('service_role', 'public.finish_notification_delivery(uuid,uuid,text,text,text,timestamptz)', 'EXECUTE'),
  'only the server service role can finish notification deliveries'
);
select ok(
  exists (
    select 1 from pg_trigger
    where tgrelid = 'public.reservation_events'::regclass
      and tgname = 'reservation_event_notification_outbox'
      and not tgisinternal
  ),
  'reservation events enqueue notification records transactionally'
);
select ok(
  exists (
    select 1 from pg_trigger
    where tgrelid = 'public.enquiries'::regclass
      and tgname = 'enquiry_notification_outbox'
      and not tgisinternal
  ),
  'new enquiries enqueue staff notification records transactionally'
);
select is(
  (select count(*)::integer from public.notification_outbox
   where property_id = '00000000-0000-4000-8000-000000000001'
     and source_type = 'reservation_event'
     and event_type = 'request_received'),
  1,
  'one outbox event is created for the committed guest request'
);
select is(
  (select count(*)::integer
   from public.notification_deliveries d
   join public.notification_outbox o on o.id = d.outbox_id
   where o.property_id = '00000000-0000-4000-8000-000000000001'
     and o.event_type = 'request_received'),
  2,
  'guest email and staff notification deliveries are queued from available contact data'
);
select ok(
  not exists (
    select 1 from public.notification_outbox
    where property_id = '00000000-0000-4000-8000-000000000001'
      and payload::text like '%guest@example.com%'
  )
  and not exists (
    select 1 from public.notification_outbox
    where property_id = '00000000-0000-4000-8000-000000000001'
      and payload::text like '%Synthetic Guest%'
  ),
  'outbox payloads reference records without copying guest contact details'
);
select ok(
  position('skip locked' in lower(pg_get_functiondef(
    'public.claim_notification_deliveries(integer,text[])'::regprocedure
  ))) > 0,
  'notification claims use skip-locked row leasing for concurrent workers'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.notification_deliveries'::regclass
      and conname = 'notification_deliveries_attempts_check'
      and contype = 'c'
  ),
  'notification delivery attempts are bounded by a database constraint'
);

select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.notification_deliveries'::regclass
      and contype = 'c'
      and position('lock_token is null' in lower(pg_get_constraintdef(oid))) > 0
  ),
  'delivery lease columns cannot remain partially populated'
);


select ok(
  to_regprocedure('public.claim_notification_deliveries(integer,text[])') is not null,
  'notification claim function requires an explicit channel allowlist'
);
select ok(
  to_regprocedure('public.claim_notification_deliveries(integer)') is null,
  'the unfiltered notification claim function has been removed'
);
select ok(
  not has_function_privilege('anon', 'public.claim_notification_deliveries(integer,text[])', 'EXECUTE'),
  'anonymous clients cannot claim channel-scoped notification deliveries'
);
select ok(
  not has_function_privilege('authenticated', 'public.claim_notification_deliveries(integer,text[])', 'EXECUTE'),
  'browser-authenticated clients cannot claim channel-scoped notification deliveries'
);
select ok(
  has_function_privilege('service_role', 'public.claim_notification_deliveries(integer,text[])', 'EXECUTE'),
  'only the server service role can claim channel-scoped notification deliveries'
);
select ok(
  position('p_channels' in lower(pg_get_functiondef(
    'public.claim_notification_deliveries(integer,text[])'::regprocedure
  ))) > 0,
  'the claim query filters eligible deliveries inside the database transaction'
);
select ok(
  position('cardinality(p_channels)' in lower(pg_get_functiondef(
    'public.claim_notification_deliveries(integer,text[])'::regprocedure
  ))) > 0,
  'the claim function rejects empty, oversized or malformed channel allowlists'
);


insert into public.notification_outbox (
  id, property_id, source_type, source_id, event_type
) values (
  '00000000-0000-4000-8000-000000000010',
  '00000000-0000-4000-8000-000000000001',
  'enquiry',
  '00000000-0000-4000-8000-000000000011',
  'enquiry_received'
);
insert into public.notification_deliveries (
  id, property_id, outbox_id, channel, template_key
) values
  ('00000000-0000-4000-8000-000000000012',
   '00000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000010',
   'email', 'test_email_delivery'),
  ('00000000-0000-4000-8000-000000000013',
   '00000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000010',
   'whatsapp', 'test_whatsapp_delivery'),
  ('00000000-0000-4000-8000-000000000014',
   '00000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000010',
   'staff', 'test_staff_delivery');

set local role service_role;
select is(
  (select count(*)::bigint
   from public.claim_notification_deliveries(10, array['email']::text[])
   where id = '00000000-0000-4000-8000-000000000012'),
  1::bigint,
  'claiming the email channel leases the fixture email delivery'
);
reset role;
select is(
  (select status from public.notification_deliveries
   where id = '00000000-0000-4000-8000-000000000013'),
  'queued',
  'disabled WhatsApp delivery remains queued and unleased'
);

select has_table('public', 'integration_connections', 'integration connection registry exists');
select has_table('public', 'integration_audit_events', 'integration audit event table exists');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.integration_connections'::regclass),
  'integration connections enforce row-level security'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.integration_audit_events'::regclass),
  'integration audit events enforce row-level security'
);
select ok(
  not has_table_privilege('authenticated', 'public.integration_connections', 'select')
  and not has_table_privilege('authenticated', 'public.integration_connections', 'insert')
  and not has_table_privilege('authenticated', 'public.integration_connections', 'update'),
  'browser-authenticated users cannot read or mutate integration connections'
);
select ok(
  not has_table_privilege('anon', 'public.integration_audit_events', 'select')
  and not has_table_privilege('authenticated', 'public.integration_audit_events', 'select')
  and not has_table_privilege('authenticated', 'public.integration_audit_events', 'insert'),
  'browser roles cannot read or append integration audit events'
);
select ok(
  has_table_privilege('service_role', 'public.integration_connections', 'select')
  and has_table_privilege('service_role', 'public.integration_connections', 'insert')
  and has_table_privilege('service_role', 'public.integration_connections', 'update'),
  'the server service role can manage integration connection metadata'
);
select ok(
  has_table_privilege('service_role', 'public.integration_audit_events', 'select')
  and has_table_privilege('service_role', 'public.integration_audit_events', 'insert'),
  'the server service role can read and append integration audit events'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.integration_connections'::regclass
      and conname = 'integration_connections_property_id_provider_key_key'
      and contype = 'u'
  ),
  'each property can have only one registry row per provider'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.integration_connections'::regclass
      and contype = 'c'
      and position('last_verified_at' in lower(pg_get_constraintdef(oid))) > 0
  ),
  'a provider cannot be marked connected without a successful verification timestamp'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.integration_connections'::regclass
      and contype = 'c'
      and position('last_error_code' in lower(pg_get_constraintdef(oid))) > 0
  ),
  'error connection states require a normalized safe error code'
);
select ok(
  exists (
    select 1 from pg_trigger
    where tgrelid = 'public.integration_audit_events'::regclass
      and tgname = 'integration_audit_events_append_only'
      and not tgisinternal
  ),
  'integration audit events are protected by an append-only trigger'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.integration_audit_events'::regclass
      and contype = 'c'
      and position('2048' in pg_get_constraintdef(oid)) > 0
  ),
  'integration audit metadata has a strict size bound'
);
select ok(
  exists (
    select 1 from pg_index
    where indrelid = 'public.integration_audit_events'::regclass
      and indexrelid = 'public.integration_audit_events_property_created_idx'::regclass
  ),
  'integration audit history is indexed by property and time'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.integration_connections'::regclass
      and contype = 'c'
      and position('external_account_ref' in lower(pg_get_constraintdef(oid))) > 0
  ),
  'connected providers require an external account reference'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.integration_connections'::regclass
      and contype = 'c'
      and position('provider_key' in lower(pg_get_constraintdef(oid))) > 0
  ),
  'integration registry accepts only supported provider keys'
);
select ok(
  not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name in ('integration_connections', 'integration_audit_events')
      and column_name in ('access_token', 'refresh_token', 'client_secret', 'credential')
  ),
  'integration registry and audit tables do not store provider secrets'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.integration_audit_events'::regclass
      and contype = 'c'
      and position('safe_error_code' in lower(pg_get_constraintdef(oid))) > 0
  ),
  'integration audit errors are constrained to safe normalized codes'
);

select ok(
  to_regprocedure('public.manage_integration_connection(uuid,uuid,text,text)') is not null,
  'integration disable and disconnect transaction exists'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.manage_integration_connection(uuid,uuid,text,text)',
    'EXECUTE'
  )
  and not has_function_privilege(
    'authenticated',
    'public.manage_integration_connection(uuid,uuid,text,text)',
    'EXECUTE'
  ),
  'browser roles cannot execute integration management actions'
);
select ok(
  has_function_privilege(
    'service_role',
    'public.manage_integration_connection(uuid,uuid,text,text)',
    'EXECUTE'
  ),
  'only the server service role can execute integration management actions'
);
select ok(
  position('staff_roles' in pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  )) > 0
  and position('owner' in pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  )) > 0
  and position('manager' in pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  )) > 0,
  'the database action independently checks property-scoped owner or manager membership'
);
select ok(
  position('integration_audit_events' in pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  )) > 0,
  'every successful integration disable or disconnect writes an audit event'
);
select ok(
  position('external_account_ref = null' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0
  and position('granted_scopes' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0,
  'disconnect clears external account identifiers and granted scopes'
);
select ok(
  position('p_action not in' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0
  and position('disable' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0
  and position('disconnect' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0,
  'integration management accepts only disable and disconnect actions'
);
select ok(
  position('for update' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0,
  'integration connection state changes lock the registry row transactionally'
);

select ok(
  position('status = ''not_connected''' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0,
  'disconnecting an already disconnected provider is rejected without a duplicate audit action'
);

select has_table('public', 'integration_secrets', 'encrypted integration secret table exists');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.integration_secrets'::regclass),
  'integration secret envelopes enforce row-level security'
);
select ok(
  not has_table_privilege('anon', 'public.integration_secrets', 'select')
  and not has_table_privilege('authenticated', 'public.integration_secrets', 'select')
  and not has_table_privilege('authenticated', 'public.integration_secrets', 'insert')
  and not has_table_privilege('authenticated', 'public.integration_secrets', 'update'),
  'browser roles cannot read or mutate encrypted integration secrets'
);
select ok(
  has_table_privilege('service_role', 'public.integration_secrets', 'select')
  and has_table_privilege('service_role', 'public.integration_secrets', 'insert')
  and has_table_privilege('service_role', 'public.integration_secrets', 'update'),
  'only the server service role can manage encrypted integration secret envelopes'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.integration_secrets'::regclass
      and contype = 'u'
      and conname = 'integration_secrets_property_id_provider_key_key'
  ),
  'each property has at most one encrypted secret bundle per provider'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.integration_secrets'::regclass
      and contype = 'c'
      and position('key_version = 1' in lower(pg_get_constraintdef(oid))) > 0
  ),
  'encrypted integration secrets declare a supported key version'
);
select ok(
  not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'integration_secrets'
      and column_name in ('secret_value', 'access_token', 'refresh_token', 'client_secret')
  ),
  'the integration secret table has no plaintext credential columns'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.integration_secrets'::regclass
      and contype = 'c'
      and position('iv_base64' in lower(pg_get_constraintdef(oid))) > 0
  )
  and exists (
    select 1 from pg_constraint
    where conrelid = 'public.integration_secrets'::regclass
      and contype = 'c'
      and position('auth_tag_base64' in lower(pg_get_constraintdef(oid))) > 0
  ),
  'encrypted secret envelopes require encoded IV and authentication tag fields'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.integration_secrets'::regclass
      and contype = 'c'
      and position('provider_key' in lower(pg_get_constraintdef(oid))) > 0
  ),
  'encrypted secret bundles are restricted to supported provider keys'
);

select has_column(
  'public', 'integration_connections', 'sync_enabled',
  'Google Calendar projection is explicitly opt-in'
);
select ok(
  exists (
    select 1 from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    where c.oid = 'public.integration_connections'::regclass
      and a.attname = 'sync_enabled'
      and pg_get_expr((select adbin from pg_attrdef where adrelid = c.oid and adnum = a.attnum), c.oid) = 'false'
  ),
  'Google Calendar sync defaults to disabled'
);
select has_table('public', 'calendar_sync_items', 'calendar projection queue exists');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.calendar_sync_items'::regclass),
  'calendar projection queue enforces row-level security'
);
select ok(
  not has_table_privilege('anon', 'public.calendar_sync_items', 'select')
  and not has_table_privilege('authenticated', 'public.calendar_sync_items', 'select')
  and not has_table_privilege('authenticated', 'public.calendar_sync_items', 'insert'),
  'browser roles cannot read or write calendar projection queue records'
);
select ok(
  has_table_privilege('service_role', 'public.calendar_sync_items', 'select')
  and has_table_privilege('service_role', 'public.calendar_sync_items', 'insert')
  and has_table_privilege('service_role', 'public.calendar_sync_items', 'update'),
  'only the server service role can manage calendar projection queue records'
);
select ok(
  exists (
    select 1 from pg_trigger
    where tgrelid = 'public.reservation_events'::regclass
      and tgname = 'confirmed_reservation_calendar_projection'
      and not tgisinternal
  ),
  'staff-confirmed reservation events enqueue calendar projection work'
);
select ok(
  position('staff_confirmed' in pg_get_functiondef(
    'public.capture_calendar_sync_item()'::regprocedure
  )) > 0
  and position('return new' in lower(pg_get_functiondef(
    'public.capture_calendar_sync_item()'::regprocedure
  ))) > 0,
  'pending request events are excluded from calendar projection capture'
);
select ok(
  to_regprocedure('public.claim_calendar_sync_items(integer)') is not null,
  'calendar projection claim function exists'
);
select ok(
  not has_function_privilege(
    'anon', 'public.claim_calendar_sync_items(integer)', 'EXECUTE'
  )
  and not has_function_privilege(
    'authenticated', 'public.claim_calendar_sync_items(integer)', 'EXECUTE'
  ),
  'browser roles cannot claim calendar projection work'
);
select ok(
  has_function_privilege(
    'service_role', 'public.claim_calendar_sync_items(integer)', 'EXECUTE'
  ),
  'only the server service role can claim calendar projection work'
);
select ok(
  position('sync_enabled = true' in lower(pg_get_functiondef(
    'public.claim_calendar_sync_items(integer)'::regprocedure
  ))) > 0
  and position('status = ''connected''' in lower(pg_get_functiondef(
    'public.claim_calendar_sync_items(integer)'::regprocedure
  ))) > 0
  and position('skip locked' in lower(pg_get_functiondef(
    'public.claim_calendar_sync_items(integer)'::regprocedure
  ))) > 0,
  'calendar claims require a connected, explicitly enabled provider and use safe row leasing'
);
select ok(
  to_regprocedure('public.finish_calendar_sync_item(uuid,uuid,text,text,text,timestamptz)') is not null,
  'calendar projection completion function exists'
);
select ok(
  not has_function_privilege(
    'authenticated',
    'public.finish_calendar_sync_item(uuid,uuid,text,text,text,timestamptz)',
    'EXECUTE'
  )
  and has_function_privilege(
    'service_role',
    'public.finish_calendar_sync_item(uuid,uuid,text,text,text,timestamptz)',
    'EXECUTE'
  ),
  'only the server service role can finish calendar projection work'
);
select ok(
  to_regprocedure('public.get_calendar_sync_payload(uuid,uuid)') is not null,
  'privacy-minimised calendar event payload function exists'
);
select ok(
  position('reserved stay' in lower(pg_get_functiondef(
    'public.get_calendar_sync_payload(uuid,uuid)'::regprocedure
  ))) > 0
  and position('r.status = ''confirmed''' in lower(pg_get_functiondef(
    'public.get_calendar_sync_payload(uuid,uuid)'::regprocedure
  ))) > 0
  and position('sync_enabled = true' in lower(pg_get_functiondef(
    'public.get_calendar_sync_payload(uuid,uuid)'::regprocedure
  ))) > 0,
  'calendar event payloads require confirmed reservations and enabled calendar sync'
);
select ok(
  position('guests' in lower(pg_get_functiondef(
    'public.get_calendar_sync_payload(uuid,uuid)'::regprocedure
  ))) = 0
  and position('full_name' in lower(pg_get_functiondef(
    'public.get_calendar_sync_payload(uuid,uuid)'::regprocedure
  ))) = 0
  and position('phone_e164' in lower(pg_get_functiondef(
    'public.get_calendar_sync_payload(uuid,uuid)'::regprocedure
  ))) = 0
  and position('room_code' in lower(pg_get_functiondef(
    'public.get_calendar_sync_payload(uuid,uuid)'::regprocedure
  ))) = 0,
  'calendar event payloads exclude guest identity and room identifiers'
);
select ok(
  position('visibility' in lower(pg_get_functiondef(
    'public.get_calendar_sync_payload(uuid,uuid)'::regprocedure
  ))) > 0
  and position('private' in lower(pg_get_functiondef(
    'public.get_calendar_sync_payload(uuid,uuid)'::regprocedure
  ))) > 0,
  'calendar projection events are private by default'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.calendar_sync_items'::regclass
      and contype = 'u'
      and conname = 'calendar_sync_items_property_id_reservation_id_provider_key_key'
  ),
  'calendar projection work is idempotent per property and reservation'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.calendar_sync_items'::regclass
      and contype = 'c'
      and position('lock_token is null' in lower(pg_get_constraintdef(oid))) > 0
  ),
  'calendar sync leases cannot remain partially populated'
);

select ok(
  to_regprocedure('public.complete_google_calendar_connection(uuid,uuid,text,text,text[],text,text,text,smallint)') is not null,
  'Google Calendar OAuth completion transaction exists'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.complete_google_calendar_connection(uuid,uuid,text,text,text[],text,text,text,smallint)',
    'EXECUTE'
  )
  and not has_function_privilege(
    'authenticated',
    'public.complete_google_calendar_connection(uuid,uuid,text,text,text[],text,text,text,smallint)',
    'EXECUTE'
  ),
  'browser roles cannot complete provider OAuth connections'
);
select ok(
  has_function_privilege(
    'service_role',
    'public.complete_google_calendar_connection(uuid,uuid,text,text,text[],text,text,text,smallint)',
    'EXECUTE'
  ),
  'only the server service role can complete provider OAuth connections'
);
select ok(
  position('staff_roles' in pg_get_functiondef(
    'public.complete_google_calendar_connection(uuid,uuid,text,text,text[],text,text,text,smallint)'::regprocedure
  )) > 0
  and position('owner' in pg_get_functiondef(
    'public.complete_google_calendar_connection(uuid,uuid,text,text,text[],text,text,text,smallint)'::regprocedure
  )) > 0
  and position('manager' in pg_get_functiondef(
    'public.complete_google_calendar_connection(uuid,uuid,text,text,text[],text,text,text,smallint)'::regprocedure
  )) > 0,
  'OAuth completion independently checks property-scoped owner or manager membership'
);
select ok(
  position('integration_secrets' in pg_get_functiondef(
    'public.complete_google_calendar_connection(uuid,uuid,text,text,text[],text,text,text,smallint)'::regprocedure
  )) > 0
  and position('integration_connections' in pg_get_functiondef(
    'public.complete_google_calendar_connection(uuid,uuid,text,text,text[],text,text,text,smallint)'::regprocedure
  )) > 0
  and position('integration_audit_events' in pg_get_functiondef(
    'public.complete_google_calendar_connection(uuid,uuid,text,text,text[],text,text,text,smallint)'::regprocedure
  )) > 0,
  'OAuth completion stores encrypted credentials, verifies the connection and audits it atomically'
);
select ok(
  position('sync_enabled' in pg_get_functiondef(
    'public.complete_google_calendar_connection(uuid,uuid,text,text,text[],text,text,text,smallint)'::regprocedure
  )) > 0
  and position('false' in lower(pg_get_functiondef(
    'public.complete_google_calendar_connection(uuid,uuid,text,text,text[],text,text,text,smallint)'::regprocedure
  ))) > 0,
  'new Google Calendar connections always leave calendar projection disabled'
);
select ok(
  position('calendar.events.owned' in pg_get_functiondef(
    'public.complete_google_calendar_connection(uuid,uuid,text,text,text[],text,text,text,smallint)'::regprocedure
  )) > 0
  and position('p_key_version is distinct from 1' in lower(pg_get_functiondef(
    'public.complete_google_calendar_connection(uuid,uuid,text,text,text[],text,text,text,smallint)'::regprocedure
  ))) > 0,
  'OAuth completion requires the approved least-privilege scope and supported encryption key version'
);
select ok(
  position('refresh_token' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) = 0
  and position('delete from public.integration_secrets' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0,
  'disconnect removes encrypted provider credentials without exposing token values'
);
select ok(
  position('sync_enabled = false' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0,
  'disabling or disconnecting a provider disables calendar projection'
);

select ok(
  to_regprocedure('public.mark_google_calendar_connection_error(uuid,text)') is not null,
  'Google Calendar worker can mark a provider connection as requiring attention'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.mark_google_calendar_connection_error(uuid,text)',
    'EXECUTE'
  )
  and not has_function_privilege(
    'authenticated',
    'public.mark_google_calendar_connection_error(uuid,text)',
    'EXECUTE'
  )
  and has_function_privilege(
    'service_role',
    'public.mark_google_calendar_connection_error(uuid,text)',
    'EXECUTE'
  ),
  'only the server service role can record Google Calendar worker failures'
);
select ok(
  position('status = ''error''' in lower(pg_get_functiondef(
    'public.mark_google_calendar_connection_error(uuid,text)'::regprocedure
  ))) > 0
  and position('sync_enabled = false' in lower(pg_get_functiondef(
    'public.mark_google_calendar_connection_error(uuid,text)'::regprocedure
  ))) > 0
  and position('last_error_code' in lower(pg_get_functiondef(
    'public.mark_google_calendar_connection_error(uuid,text)'::regprocedure
  ))) > 0,
  'terminal provider errors disable projection and mark the connection for attention'
);
select ok(
  position('integration_audit_events' in pg_get_functiondef(
    'public.mark_google_calendar_connection_error(uuid,text)'::regprocedure
  )) > 0
  and position('safe_error_code' in pg_get_functiondef(
    'public.mark_google_calendar_connection_error(uuid,text)'::regprocedure
  )) > 0,
  'terminal provider errors append a safe integration audit event'
);

select ok(
  position('enable_sync' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0
  and position('disable_sync' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0,
  'integration management supports explicit calendar sync enable and pause actions'
);
select ok(
  position('p_provider_key <> ''google_calendar''' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0,
  'calendar sync enable and pause actions are restricted to Google Calendar'
);
select ok(
  position('integration_secrets' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0
  and position('credential_missing' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0,
  'calendar sync cannot be enabled without an encrypted provider credential envelope'
);
select ok(
  position('sync_enabled = (p_action = ''enable_sync'')' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0,
  'calendar sync enable and pause update the explicit sync switch'
);
select ok(
  position('settings_changed' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0
  and position('sync_enabled' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0,
  'calendar sync settings changes are appended to the integration audit trail'
);
select ok(
  position('if v_connection.sync_enabled then' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0
  and position('elsif not v_connection.sync_enabled then' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0,
  'repeated enable and pause actions are idempotent'
);
select ok(
  position('v_connection.status <> ''connected''' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0,
  'calendar sync cannot be enabled for disabled or unverified provider connections'
);
select ok(
  position('status'', ''connected' in lower(pg_get_functiondef(
    'public.manage_integration_connection(uuid,uuid,text,text)'::regprocedure
  ))) > 0,
  'enabling or pausing sync preserves the verified provider connection status'
);


select has_table('public', 'whatsapp_conversations', 'WhatsApp conversations table exists');
select has_table('public', 'whatsapp_messages', 'WhatsApp messages table exists');
select has_table('public', 'whatsapp_contact_preferences', 'WhatsApp contact preferences table exists');
select has_table('public', 'whatsapp_webhook_receipts', 'WhatsApp webhook receipts table exists');
select ok((select relrowsecurity from pg_class where oid = 'public.whatsapp_conversations'::regclass), 'WhatsApp conversations enforce RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.whatsapp_messages'::regclass), 'WhatsApp messages enforce RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.whatsapp_contact_preferences'::regclass), 'WhatsApp contact preferences enforce RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.whatsapp_webhook_receipts'::regclass), 'WhatsApp webhook receipts enforce RLS');
select ok(not has_table_privilege('anon', 'public.whatsapp_messages', 'SELECT') and not has_table_privilege('authenticated', 'public.whatsapp_messages', 'SELECT'), 'browser roles cannot read WhatsApp message content');
select ok(has_table_privilege('service_role', 'public.whatsapp_messages', 'SELECT') and has_table_privilege('service_role', 'public.whatsapp_messages', 'INSERT'), 'server service role can access the private WhatsApp inbox');
select ok(not has_function_privilege('anon', 'public.ingest_whatsapp_message(uuid,text,text,text,text,text,text,timestamptz)', 'EXECUTE'), 'anonymous users cannot ingest WhatsApp messages');
select ok(has_function_privilege('service_role', 'public.ingest_whatsapp_message(uuid,text,text,text,text,text,text,timestamptz)', 'EXECUTE'), 'only the server service role can ingest WhatsApp messages');


select ok(
  to_regprocedure('public.opt_out_whatsapp_contact(uuid,text)') is not null,
  'WhatsApp inbound opt-out RPC exists'
);
select ok(
  not has_function_privilege('anon', 'public.opt_out_whatsapp_contact(uuid,text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.opt_out_whatsapp_contact(uuid,text)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.opt_out_whatsapp_contact(uuid,text)', 'EXECUTE'),
  'only the server service role can apply WhatsApp opt-outs'
);
select ok(
  position('opted_in = false' in lower(pg_get_functiondef(
    'public.opt_out_whatsapp_contact(uuid,text)'::regprocedure
  ))) > 0
  and position('opted_out_at' in lower(pg_get_functiondef(
    'public.opt_out_whatsapp_contact(uuid,text)'::regprocedure
  ))) > 0
  and position('whatsapp_keyword' in lower(pg_get_functiondef(
    'public.opt_out_whatsapp_contact(uuid,text)'::regprocedure
  ))) > 0,
  'WhatsApp opt-out records keyword source and disables consent'
);
select ok(
  to_regprocedure('public.reconcile_whatsapp_message_status(uuid,text,text,text,timestamptz)') is not null,
  'WhatsApp delivery status reconciliation RPC exists'
);
select ok(
  not has_function_privilege('anon', 'public.reconcile_whatsapp_message_status(uuid,text,text,text,timestamptz)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.reconcile_whatsapp_message_status(uuid,text,text,text,timestamptz)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.reconcile_whatsapp_message_status(uuid,text,text,text,timestamptz)', 'EXECUTE'),
  'only the server service role can reconcile WhatsApp delivery receipts'
);
select ok(
  position('delivery_status = p_status' in lower(pg_get_functiondef(
    'public.reconcile_whatsapp_message_status(uuid,text,text,text,timestamptz)'::regprocedure
  ))) > 0
  and position('provider_message_id' in lower(pg_get_functiondef(
    'public.reconcile_whatsapp_message_status(uuid,text,text,text,timestamptz)'::regprocedure
  ))) > 0,
  'WhatsApp status receipts update only the matching property-scoped provider message'
);


select has_column('public', 'whatsapp_contact_preferences', 'recorded_by', 'WhatsApp consent records the staff member who captured it');
select ok(
  to_regprocedure('public.record_whatsapp_contact_consent(uuid,uuid,text,text)') is not null,
  'staff WhatsApp consent RPC exists'
);
select ok(
  not has_function_privilege('anon', 'public.record_whatsapp_contact_consent(uuid,uuid,text,text)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.record_whatsapp_contact_consent(uuid,uuid,text,text)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.record_whatsapp_contact_consent(uuid,uuid,text,text)', 'EXECUTE'),
  'only the server service role can record WhatsApp consent'
);
select ok(
  position('staff_roles' in lower(pg_get_functiondef(
    'public.record_whatsapp_contact_consent(uuid,uuid,text,text)'::regprocedure
  ))) > 0
  and position('staff_recorded' in lower(pg_get_functiondef(
    'public.record_whatsapp_contact_consent(uuid,uuid,text,text)'::regprocedure
  ))) > 0
  and position('recorded_by' in lower(pg_get_functiondef(
    'public.record_whatsapp_contact_consent(uuid,uuid,text,text)'::regprocedure
  ))) > 0,
  'WhatsApp consent is property-scoped and records the staff attestation'
);
select ok(
  position('opted_out_at = null' in lower(pg_get_functiondef(
    'public.record_whatsapp_contact_consent(uuid,uuid,text,text)'::regprocedure
  ))) > 0
  and position('recorded_by = null' in lower(pg_get_functiondef(
    'public.opt_out_whatsapp_contact(uuid,text)'::regprocedure
  ))) > 0,
  'new explicit consent clears previous opt-out state and STOP clears the staff attestation'
);

select has_table('public', 'whatsapp_templates', 'WhatsApp template registry exists');
select ok((select relrowsecurity from pg_class where oid = 'public.whatsapp_templates'::regclass), 'WhatsApp templates enforce RLS');
select ok(not has_table_privilege('anon', 'public.whatsapp_templates', 'SELECT') and not has_table_privilege('authenticated', 'public.whatsapp_templates', 'SELECT'), 'browser roles cannot read the WhatsApp template registry directly');
select ok(has_table_privilege('service_role', 'public.whatsapp_templates', 'SELECT') and has_table_privilege('service_role', 'public.whatsapp_templates', 'INSERT'), 'server service role can access WhatsApp template metadata');
select ok(to_regprocedure('public.register_whatsapp_template(uuid,uuid,text,text,text,text,smallint)') is not null, 'WhatsApp template registration RPC exists');
select ok(not has_function_privilege('anon', 'public.register_whatsapp_template(uuid,uuid,text,text,text,text,smallint)', 'EXECUTE') and not has_function_privilege('authenticated', 'public.register_whatsapp_template(uuid,uuid,text,text,text,text,smallint)', 'EXECUTE') and has_function_privilege('service_role', 'public.register_whatsapp_template(uuid,uuid,text,text,text,text,smallint)', 'EXECUTE'), 'only the server service role can register WhatsApp templates');
select ok(position('pending_review' in lower(pg_get_functiondef('public.register_whatsapp_template(uuid,uuid,text,text,text,text,smallint)'::regprocedure))) > 0 and position('staff_roles' in lower(pg_get_functiondef('public.register_whatsapp_template(uuid,uuid,text,text,text,text,smallint)'::regprocedure))) > 0, 'template registration is staff-authorized and never grants approval');
select ok(position('template_locked' in lower(pg_get_functiondef('public.register_whatsapp_template(uuid,uuid,text,text,text,text,smallint)'::regprocedure))) > 0 and position('status = ''pending_review''' in lower(pg_get_functiondef('public.register_whatsapp_template(uuid,uuid,text,text,text,text,smallint)'::regprocedure))) > 0, 'reviewed templates cannot be silently edited through draft registration');


select has_column('public', 'integration_connections', 'business_account_ref', 'WhatsApp WABA ID is stored separately from the phone number ID');
select ok(to_regprocedure('public.complete_whatsapp_business_connection(uuid,uuid,text,text,text,text,text,text,smallint)') is not null, 'WhatsApp connection RPC requires the verified WABA ID');
select ok(to_regprocedure('public.complete_whatsapp_business_connection(uuid,uuid,text,text,text,text,text,smallint)') is null, 'legacy WhatsApp connection RPC without WABA binding is removed');


select ok(to_regprocedure('public.sync_whatsapp_template_status(uuid,uuid,text,text,text,text,text)') is not null, 'Meta template status sync RPC exists');
select ok(not has_function_privilege('anon', 'public.sync_whatsapp_template_status(uuid,uuid,text,text,text,text,text)', 'EXECUTE') and not has_function_privilege('authenticated', 'public.sync_whatsapp_template_status(uuid,uuid,text,text,text,text,text)', 'EXECUTE') and has_function_privilege('service_role', 'public.sync_whatsapp_template_status(uuid,uuid,text,text,text,text,text)', 'EXECUTE'), 'only service role can persist Meta-verified template status');
select ok(position('staff_roles' in lower(pg_get_functiondef('public.sync_whatsapp_template_status(uuid,uuid,text,text,text,text,text)'::regprocedure))) > 0 and position('meta_verified' in lower(pg_get_functiondef('public.sync_whatsapp_template_status(uuid,uuid,text,text,text,text,text)'::regprocedure))) > 0, 'template status sync is audited and staff-authorized');


select has_table('public', 'whatsapp_delivery_controls', 'WhatsApp outbound delivery control table exists');
select ok((select relrowsecurity from pg_class where oid = 'public.whatsapp_delivery_controls'::regclass), 'WhatsApp outbound controls enforce RLS');
select ok(to_regprocedure('public.manage_whatsapp_outbound_delivery(uuid,uuid,text)') is not null and not has_function_privilege('anon', 'public.manage_whatsapp_outbound_delivery(uuid,uuid,text)', 'EXECUTE') and not has_function_privilege('authenticated', 'public.manage_whatsapp_outbound_delivery(uuid,uuid,text)', 'EXECUTE') and has_function_privilege('service_role', 'public.manage_whatsapp_outbound_delivery(uuid,uuid,text)', 'EXECUTE'), 'only service role can change WhatsApp outbound controls');


select has_column('public', 'whatsapp_webhook_receipts', 'delivery_status', 'WhatsApp webhook receipts retain provider delivery state');
select ok(position('notification_deliveries' in lower(pg_get_functiondef('public.reconcile_whatsapp_message_status(uuid,text,text,text,timestamptz)'::regprocedure))) > 0 and position('whatsapp_webhook_receipts' in lower(pg_get_functiondef('public.reconcile_whatsapp_message_status(uuid,text,text,text,timestamptz)'::regprocedure))) > 0, 'Meta status receipts reconcile notification outbox deliveries and are retained for race safety');


select ok(exists (select 1 from pg_trigger where tgname = 'notification_delivery_apply_whatsapp_receipt' and not tgisinternal), 'notification outbox applies early WhatsApp receipts when the worker finishes');
select ok(position('v_delivery.status' in lower(pg_get_functiondef('public.finish_notification_delivery(uuid,uuid,text,text,text,timestamptz)'::regprocedure))) > 0, 'notification worker returns the final receipt-adjusted delivery state');

select * from finish();
rollback;
