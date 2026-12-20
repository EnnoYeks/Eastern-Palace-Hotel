-- Property-scoped WhatsApp template inventory.
-- Staff may register a template for review, but this RPC cannot approve it.
-- Approval must come from a future verified Meta template-status sync.

create table public.whatsapp_templates (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete restrict,
  template_name text not null check (template_name ~ '^[a-z][a-z0-9_]{2,511}$'),
  language_code text not null check (language_code ~ '^[a-z]{2,3}(_[A-Z]{2})?$'),
  category text not null check (category in ('utility', 'authentication', 'marketing')),
  purpose text not null check (length(purpose) between 3 and 240),
  parameter_count smallint not null default 0 check (parameter_count between 0 and 10),
  status text not null default 'pending_review'
    check (status in ('pending_review', 'approved', 'rejected', 'paused')),
  meta_template_id text check (meta_template_id is null or length(meta_template_id) between 1 and 200),
  verified_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (property_id, template_name, language_code),
  unique (property_id, id),
  check ((status = 'approved') = (meta_template_id is not null and verified_at is not null))
);
create index whatsapp_templates_property_status_idx
  on public.whatsapp_templates(property_id, status, template_name);

alter table public.whatsapp_templates enable row level security;
revoke all on public.whatsapp_templates from anon, authenticated;
grant all on public.whatsapp_templates to service_role;

create or replace function public.register_whatsapp_template(
  p_property_id uuid,
  p_actor_user_id uuid,
  p_template_name text,
  p_language_code text,
  p_category text,
  p_purpose text,
  p_parameter_count smallint
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_template public.whatsapp_templates%rowtype;
begin
  if p_property_id is null
    or p_actor_user_id is null
    or p_template_name is null
    or p_template_name !~ '^[a-z][a-z0-9_]{2,511}$'
    or p_language_code is null
    or p_language_code !~ '^[a-z]{2,3}(_[A-Z]{2})?$'
    or p_category is null
    or p_category not in ('utility', 'authentication', 'marketing')
    or p_purpose is null
    or length(p_purpose) < 3
    or length(p_purpose) > 240
    or p_parameter_count is null
    or p_parameter_count < 0
    or p_parameter_count > 10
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

  insert into public.whatsapp_templates (
    property_id, template_name, language_code, category, purpose,
    parameter_count, status, created_by
  ) values (
    p_property_id, p_template_name, p_language_code, p_category, p_purpose,
    p_parameter_count, 'pending_review', p_actor_user_id
  )
  on conflict (property_id, template_name, language_code) do update
    set category = excluded.category,
        purpose = excluded.purpose,
        parameter_count = excluded.parameter_count,
        updated_at = now()
    where public.whatsapp_templates.status = 'pending_review'
  returning * into v_template;

  if not found then
    return jsonb_build_object('error', 'template_locked');
  end if;

  insert into public.integration_audit_events (
    property_id, actor_user_id, provider_key, action, outcome, metadata
  ) values (
    p_property_id, p_actor_user_id, 'whatsapp', 'settings_changed', 'success',
    jsonb_build_object(
      'template_name', v_template.template_name,
      'language_code', v_template.language_code,
      'status', v_template.status
    )
  );

  return jsonb_build_object(
    'status', 'saved',
    'template', jsonb_build_object(
      'id', v_template.id,
      'template_name', v_template.template_name,
      'language_code', v_template.language_code,
      'category', v_template.category,
      'purpose', v_template.purpose,
      'parameter_count', v_template.parameter_count,
      'status', v_template.status
    )
  );
end;
$$;

revoke all on function public.register_whatsapp_template(uuid,uuid,text,text,text,text,smallint)
  from public, anon, authenticated;
grant execute on function public.register_whatsapp_template(uuid,uuid,text,text,text,text,smallint)
  to service_role;
