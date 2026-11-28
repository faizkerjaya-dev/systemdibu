-- =============================================================================
-- Fasa 1 · Migrasi 04 · Konteks pengguna, kebenaran & skop
-- Semua fungsi SECURITY DEFINER dengan search_path tetap, supaya polisi RLS
-- boleh memanggilnya tanpa rekursi dan tanpa membuka jadual kepada klien.
-- =============================================================================

create or replace function app.current_company_id()
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select company_id from public.users where id = auth.uid() and is_active
$$;

create or replace function app.current_user_type()
returns public.user_type language sql stable security definer set search_path = public, pg_temp as $$
  select user_type from public.users where id = auth.uid() and is_active
$$;

create or replace function app.current_employee_id()
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select employee_id from public.users where id = auth.uid() and is_active
$$;

create or replace function app.current_agent_id()
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select agent_id from public.users where id = auth.uid() and is_active
$$;

create or replace function app.current_distributor_id()
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select distributor_id from public.users where id = auth.uid() and is_active
$$;

-- Tugasan peranan yang sah hari ini, bagi pengguna semasa, yang memberi kebenaran p_code
create or replace function app.active_grants(p_code text)
returns table (scope_type public.scope_type, scope_id uuid)
language sql stable security definer set search_path = public, pg_temp as $$
  select ur.scope_type, ur.scope_id
  from public.user_roles ur
  join public.users u            on u.id = ur.user_id and u.is_active
  join public.role_permissions rp on rp.role_id = ur.role_id
  join public.permissions p       on p.id = rp.permission_id
  where ur.user_id = auth.uid()
    and p.code = p_code
    and ur.valid_from <= current_date
    and (ur.valid_to is null or ur.valid_to >= current_date)
$$;

create or replace function app.has_permission(p_code text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from app.active_grants(p_code))
$$;

-- Skop ALL bagi kebenaran ini?
create or replace function app.has_scope_all(p_code text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from app.active_grants(p_code) where scope_type = 'ALL')
$$;

-- Senarai id jabatan / gudang yang dibenarkan untuk kebenaran ini
create or replace function app.scope_ids(p_code text, p_scope public.scope_type)
returns uuid[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct scope_id), '{}') from app.active_grants(p_code)
  where scope_type = p_scope and scope_id is not null
$$;

create or replace function app.has_scope(p_code text, p_scope public.scope_type)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from app.active_grants(p_code) where scope_type = p_scope)
$$;

-- Untuk API: kebenaran pengguna semasa (digunakan untuk menu & butang)
create or replace function public.my_permissions()
returns table (code text, scope_type public.scope_type, scope_id uuid)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.code, ur.scope_type, ur.scope_id
  from public.user_roles ur
  join public.users u            on u.id = ur.user_id and u.is_active
  join public.role_permissions rp on rp.role_id = ur.role_id
  join public.permissions p       on p.id = rp.permission_id
  where ur.user_id = auth.uid()
    and ur.valid_from <= current_date
    and (ur.valid_to is null or ur.valid_to >= current_date)
$$;

-- Pengecualian kebenaran yang seragam (ditangkap API sebagai FORBIDDEN)
create or replace function app.require_permission(p_code text)
returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not app.has_permission(p_code) then
    raise exception 'FORBIDDEN: memerlukan kebenaran %', p_code using errcode = '42501';
  end if;
end $$;
