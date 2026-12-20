-- Staff-mediated Path 2 decisions. Every acceptance creates a physical allocation
-- in the same transaction as the reservation state change and audit events.
create or replace function public.process_staff_reservation_decision(
  p_property_id uuid,
  p_reservation_id uuid,
  p_actor_user_id uuid,
  p_decision text,
  p_room_id uuid,
  p_note text,
  p_alternative jsonb,
  p_idempotency_hash text,
  p_request_hash text,
  p_idempotency_expires_at timestamptz
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_reservation public.reservations%rowtype;
  v_before jsonb;
  v_after jsonb;
  v_response jsonb;
  v_idempotency_id uuid;
  v_existing_hash text;
  v_event_type text;
begin
  if p_property_id is null
    or p_reservation_id is null
    or p_actor_user_id is null
    or p_decision is null
    or p_decision not in ('accept', 'decline', 'alternative')
    or p_idempotency_hash is null
    or p_idempotency_hash !~ '^[a-f0-9]{64}$'
    or p_request_hash is null
    or p_request_hash !~ '^[a-f0-9]{64}$'
    or p_idempotency_expires_at is null
    or p_idempotency_expires_at <= now()
    or length(coalesce(p_note, '')) > 1000
    or (p_decision = 'accept' and p_room_id is null)
    or (p_decision <> 'accept' and p_room_id is not null)
    or (p_decision = 'alternative' and (
      p_alternative is null or jsonb_typeof(p_alternative) <> 'object'
    ))
    or (p_decision <> 'alternative' and p_alternative is not null)
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  -- Re-check authorization inside the transaction. The HTTP layer separately
  -- verifies the Supabase access token and MFA assurance level.
  if not exists (
    select 1 from public.staff_roles sr
    where sr.property_id = p_property_id
      and sr.user_id = p_actor_user_id
      and sr.role in ('owner', 'manager', 'reception')
  ) then
    return jsonb_build_object('error', 'forbidden');
  end if;

  delete from public.idempotency_keys\n    where property_id = p_property_id\n      and operation = 'staff_reservation_decision'\n      and expires_at <= now();\n\n  insert into public.idempotency_keys (
    property_id, operation, key_hash, request_hash, expires_at
  ) values (
    p_property_id, 'staff_reservation_decision',
    p_idempotency_hash, p_request_hash, p_idempotency_expires_at
  )
  on conflict (property_id, operation, key_hash) do nothing
  returning id into v_idempotency_id;

  if v_idempotency_id is null then
    select ik.response_body, ik.request_hash
      into v_response, v_existing_hash
      from public.idempotency_keys ik
      where ik.property_id = p_property_id
        and ik.operation = 'staff_reservation_decision'
        and ik.key_hash = p_idempotency_hash
      for update;

    if v_existing_hash is distinct from p_request_hash then
      return jsonb_build_object('error', 'idempotency_key_reused');
    end if;

    if v_response is not null then
      return v_response;
    end if;

    return jsonb_build_object('error', 'request_in_progress');
  end if;

  select r.* into v_reservation
    from public.reservations r
    where r.property_id = p_property_id
      and r.id = p_reservation_id
    for update;

  if not found then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'not_found');
  end if;

  if v_reservation.status <> 'pending' then
    delete from public.idempotency_keys where id = v_idempotency_id;
    return jsonb_build_object('error', 'already_processed');
  end if;

  v_before := jsonb_build_object(
    'status', v_reservation.status,
    'check_in', v_reservation.check_in,
    'check_out', v_reservation.check_out,
    'requested_room_type_id', v_reservation.requested_room_type_id
  );

  if p_decision = 'accept' then
    if not exists (
      select 1
      from public.rooms rm
      join public.room_types rt
        on rt.property_id = rm.property_id and rt.id = rm.room_type_id
      where rm.property_id = p_property_id
        and rm.id = p_room_id
        and rm.room_type_id = v_reservation.requested_room_type_id
        and rm.status = 'active'
        and rt.active = true\n        and rt.max_guests >= (v_reservation.adults + v_reservation.children)
    ) then
      delete from public.idempotency_keys where id = v_idempotency_id;
      return jsonb_build_object('error', 'room_unavailable');
    end if;

    if exists (
      select 1 from public.room_blocks rb
      where rb.property_id = p_property_id
        and rb.room_id = p_room_id
        and rb.check_in < v_reservation.check_out
        and rb.check_out > v_reservation.check_in
    ) then
      delete from public.idempotency_keys where id = v_idempotency_id;
      return jsonb_build_object('error', 'room_conflict');
    end if;

    begin
      insert into public.stay_allocations (
        property_id, reservation_id, room_id, status, check_in, check_out
      ) values (
        p_property_id, p_reservation_id, p_room_id, 'confirmed',
        v_reservation.check_in, v_reservation.check_out
      );
    exception when exclusion_violation then
      delete from public.idempotency_keys where id = v_idempotency_id;
      return jsonb_build_object('error', 'room_conflict');
    end;

    update public.reservations
      set status = 'confirmed', updated_at = now()
      where property_id = p_property_id and id = p_reservation_id;

    v_event_type := 'staff_confirmed';
    v_after := v_before || jsonb_build_object(
      'status', 'confirmed', 'room_id', p_room_id
    );
  elsif p_decision = 'decline' then
    update public.reservations
      set status = 'not_available', updated_at = now()
      where property_id = p_property_id and id = p_reservation_id;

    v_event_type := 'staff_declined';
    v_after := v_before || jsonb_build_object('status', 'not_available');
  else
    update public.reservations
      set status = 'not_available', updated_at = now()
      where property_id = p_property_id and id = p_reservation_id;

    v_event_type := 'alternative_offered';
    v_after := v_before || jsonb_build_object(
      'status', 'not_available', 'alternative', p_alternative
    );
  end if;

  insert into public.reservation_events (
    property_id, reservation_id, actor_user_id, event_type, metadata
  ) values (
    p_property_id, p_reservation_id, p_actor_user_id, v_event_type,
    jsonb_strip_nulls(jsonb_build_object(
      'note', nullif(trim(coalesce(p_note, '')), ''),
      'room_id', case when p_decision = 'accept' then p_room_id end,
      'alternative', case when p_decision = 'alternative' then p_alternative end
    ))
  );

  insert into public.audit_logs (
    property_id, actor_user_id, action, entity_type, entity_id,
    before_state, after_state
  ) values (
    p_property_id, p_actor_user_id, 'reservation.' || p_decision,
    'reservation', p_reservation_id, v_before, v_after
  );

  v_response := jsonb_build_object(
    'reservationId', p_reservation_id,
    'status', case when p_decision = 'accept' then 'confirmed' else 'not_available' end,
    'decision', p_decision
  );

  update public.idempotency_keys
    set response_status = 200, response_body = v_response
    where id = v_idempotency_id;

  return v_response;
end;
$$;

revoke all on function public.process_staff_reservation_decision(
  uuid, uuid, uuid, text, uuid, text, jsonb, text, text, timestamptz
) from public, anon, authenticated;
grant execute on function public.process_staff_reservation_decision(
  uuid, uuid, uuid, text, uuid, text, jsonb, text, text, timestamptz
) to service_role;
