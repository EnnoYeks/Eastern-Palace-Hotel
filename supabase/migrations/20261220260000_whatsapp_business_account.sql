-- Persist the verified WhatsApp Business Account ID alongside its phone number.
-- Template status reads require the WABA ID; it is not inferred from a phone ID.

alter table public.integration_connections
  add column business_account_ref text
  check (
    business_account_ref is null
    or (
      provider_key = 'whatsapp'
      and business_account_ref ~ '^[0-9]{5,30}$'
    )
  );

drop function public.complete_whatsapp_business_connection(
  uuid, uuid, text, text, text, text, text, smallint
);

create function public.complete_whatsapp_business_connection(
  p_property_id uuid,
  p_actor_user_id uuid,
  p_phone_number_id text,
  p_business_account_id text,
  p_account_label text,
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
    or p_phone_number_id is null
    or p_phone_number_id !~ '^[0-9]{5,30}$'
    or p_business_account_id is null
    or p_business_account_id !~ '^[0-9]{5,30}$'
    or p_account_label is null
    or length(p_account_label) < 1
    or length(p_account_label) > 120
    or p_ciphertext_base64 is null
    or p_ciphertext_base64 !~ '^[A-Za-z0-9+/]+={0,2}$'
    or p_iv_base64 is null
    or p_iv_base64 !~ '^[A-Za-z0-9+/]{16}$'
    or p_auth_tag_base64 is null
    or p_auth_tag_base64 !~ '^[A-Za-z0-9+/]{22}==$'
    or p_key_version <> 1
  then
    return jsonb_build_object('error', 'invalid_request');
  end if;

  if not exists (
    select 1 from public.staff_roles sr
    where sr.property_id = p_property_id
      and sr.user_id = p_actor_user_id
      and sr.role in ('owner', 'manager')
  ) then
    return jsonb_build_object('error', 'forbidden');
  end if;

  insert into public.integration_secrets (
    property_id, provider_key, ciphertext_base64, iv_base64,
    auth_tag_base64, key_version, updated_at
  ) values (
    p_property_id, 'whatsapp', p_ciphertext_base64, p_iv_base64,
    p_auth_tag_base64, p_key_version, now()
  )
  on conflict (property_id, provider_key) do update
    set ciphertext_base64 = excluded.ciphertext_base64,
        iv_base64 = excluded.iv_base64,
        auth_tag_base64 = excluded.auth_tag_base64,
        key_version = excluded.key_version,
        updated_at = now();

  insert into public.integration_connections (
    property_id, provider_key, status, account_label,
    external_account_ref, business_account_ref, granted_scopes, connected_by,
    connected_at, last_verified_at, last_error_code, updated_at
  ) values (
    p_property_id, 'whatsapp', 'connected', p_account_label,
    p_phone_number_id, p_business_account_id, '{}', p_actor_user_id,
    now(), now(), null, now()
  )
  on conflict (property_id, provider_key) do update
    set status = 'connected',
        account_label = excluded.account_label,
        external_account_ref = excluded.external_account_ref,
        business_account_ref = excluded.business_account_ref,
        granted_scopes = '{}',
        connected_by = excluded.connected_by,
        connected_at = now(),
        last_verified_at = now(),
        last_error_code = null,
        updated_at = now();

  insert into public.integration_audit_events (
    property_id, actor_user_id, provider_key, action, outcome, metadata
  ) values (
    p_property_id, p_actor_user_id, 'whatsapp',
    'connection_verified', 'success',
    jsonb_build_object(
      'phone_number_id', p_phone_number_id,
      'business_account_id', p_business_account_id
    )
  );

  return jsonb_build_object('status', 'connected');
end;
$$;

revoke all on function public.complete_whatsapp_business_connection(
  uuid, uuid, text, text, text, text, text, text, smallint
) from public, anon, authenticated;
grant execute on function public.complete_whatsapp_business_connection(
  uuid, uuid, text, text, text, text, text, text, smallint
) to service_role;
