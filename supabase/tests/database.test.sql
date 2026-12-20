begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

select has_table('public', 'properties', 'properties table exists');
select has_table('public', 'staff_roles', 'staff roles table exists');
select has_table('public', 'reservations', 'reservations table exists');
select has_table('public', 'stay_allocations', 'stay allocations table exists');
select has_table('public', 'room_blocks', 'room blocks table exists');
select has_table('public', 'reservation_events', 'reservation events table exists');
select has_column('public', 'stay_allocations', 'stay_range', 'stay range is generated');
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

select * from finish();
rollback;
