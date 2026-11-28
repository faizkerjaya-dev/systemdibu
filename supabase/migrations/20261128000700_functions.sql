-- =============================================================================
-- Fasa 1 · Migrasi 07 · Fungsi API: penomboran, tetapan, pengguna & peranan
-- Fungsi public.* boleh dipanggil melalui supabase.rpc(); semuanya menyemak
-- kebenaran di pelayan dan merekod audit.
-- =============================================================================

-- ---------------------------------------------------------------- penomboran dokumen
-- Corak: {YYYY} {YY} {MM} {DD} {SEQ:n}. Baris dikunci FOR UPDATE supaya
-- permintaan serentak tidak pernah menerima nombor yang sama.
create or replace function app.format_number(p_pattern text, p_seq bigint, p_at timestamptz)
returns text language plpgsql immutable as $$
declare
  v text := p_pattern;
  v_width int;
begin
  v := replace(v, '{YYYY}', to_char(p_at, 'YYYY'));
  v := replace(v, '{YY}',   to_char(p_at, 'YY'));
  v := replace(v, '{MM}',   to_char(p_at, 'MM'));
  v := replace(v, '{DD}',   to_char(p_at, 'DD'));
  v_width := coalesce((regexp_match(v, '\{SEQ:(\d+)\}'))[1]::int, 1);
  v := regexp_replace(v, '\{SEQ:\d+\}', lpad(p_seq::text, greatest(v_width, length(p_seq::text)), '0'));
  return v;
end $$;

create or replace function public.next_document_number(p_doc_type text)
returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  s public.number_sequences%rowtype;
  v_now timestamptz := now() at time zone 'Asia/Kuala_Lumpur';
  v_period text;
  v_seq bigint;
begin
  if app.current_company_id() is null then
    raise exception 'FORBIDDEN: tiada sesi pengguna' using errcode = '42501';
  end if;
  select * into s from public.number_sequences
   where company_id = app.current_company_id() and doc_type = p_doc_type
   for update;
  if not found then
    raise exception 'NO_SEQUENCE: tiada corak penomboran untuk %', p_doc_type using errcode = 'P0002';
  end if;
  v_period := case s.reset_policy when 'YEARLY' then to_char(v_now, 'YYYY')
                                  when 'MONTHLY' then to_char(v_now, 'YYYYMM') else null end;
  v_seq := case when s.reset_policy <> 'NEVER' and s.period_key is distinct from v_period then 1 else s.next_value end;
  update public.number_sequences set next_value = v_seq + 1, period_key = v_period where id = s.id;
  return app.format_number(s.pattern, v_seq, v_now);
end $$;

-- ---------------------------------------------------------------- tetapan
create or replace function public.get_setting(p_key text)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select value from public.system_settings where company_id = app.current_company_id() and key = p_key
$$;

-- ---------------------------------------------------------------- pengguna & peranan
-- Tugaskan peranan. Peraturan:
--  1. memerlukan user.manage;
--  2. tidak boleh mengubah peranan diri sendiri (pengasingan tugas);
--  3. hanya pemegang role.manage boleh memberi peranan SUPER_ADMIN;
--  4. peranan AGENT/DISTRIBUTOR hanya untuk jenis pengguna sepadan, dengan skop OWN_ACCOUNT.
create or replace function public.assign_user_role(
  p_user_id uuid, p_role_code text, p_scope public.scope_type default 'ALL',
  p_scope_id uuid default null, p_valid_to date default null, p_reason text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_role public.roles%rowtype;
  v_target public.users%rowtype;
  v_id uuid;
begin
  perform app.require_permission('user.manage');
  if p_user_id = auth.uid() then
    raise exception 'SELF_ASSIGNMENT: tidak boleh menukar peranan sendiri' using errcode = '42501';
  end if;
  select * into v_target from public.users where id = p_user_id and company_id = app.current_company_id();
  if not found then raise exception 'NOT_FOUND: pengguna tidak wujud' using errcode = 'P0002'; end if;
  select * into v_role from public.roles where code = p_role_code;
  if not found then raise exception 'NOT_FOUND: peranan % tidak wujud', p_role_code using errcode = 'P0002'; end if;
  if v_role.code = 'SUPER_ADMIN' and not app.has_permission('role.manage') then
    raise exception 'FORBIDDEN: hanya Super Admin boleh memberi peranan SUPER_ADMIN' using errcode = '42501';
  end if;
  if v_role.code in ('AGENT', 'DISTRIBUTOR') then
    if v_target.user_type::text <> v_role.code or p_scope <> 'OWN_ACCOUNT' then
      raise exception 'INVALID_ROLE: peranan % hanya untuk pengguna jenis % dengan skop OWN_ACCOUNT', v_role.code, v_role.code using errcode = '22023';
    end if;
  elsif v_target.user_type <> 'STAFF' then
    raise exception 'INVALID_ROLE: pengguna portal hanya boleh memegang peranan AGENT/DISTRIBUTOR' using errcode = '22023';
  end if;
  if p_scope = 'DEPARTMENT' and not exists (select 1 from public.departments where id = p_scope_id and company_id = app.current_company_id()) then
    raise exception 'INVALID_SCOPE: jabatan tidak wujud' using errcode = '22023';
  end if;
  if p_scope = 'WAREHOUSE' and not exists (select 1 from public.warehouses where id = p_scope_id and company_id = app.current_company_id()) then
    raise exception 'INVALID_SCOPE: gudang tidak wujud' using errcode = '22023';
  end if;

  insert into public.user_roles (user_id, role_id, scope_type, scope_id, valid_to)
  values (p_user_id, v_role.id, p_scope, case when p_scope in ('DEPARTMENT', 'WAREHOUSE') then p_scope_id end, p_valid_to)
  returning id into v_id;
  perform app.write_audit('ASSIGN_ROLE', 'users', p_user_id,
    jsonb_build_object('role', p_role_code, 'scope', p_scope, 'scope_id', p_scope_id, 'valid_to', p_valid_to), p_reason);
  return v_id;
end $$;

create or replace function public.revoke_user_role(p_user_role_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v public.user_roles%rowtype; v_code text;
begin
  perform app.require_permission('user.manage');
  select ur.* into v from public.user_roles ur join public.users u on u.id = ur.user_id
   where ur.id = p_user_role_id and u.company_id = app.current_company_id();
  if not found then raise exception 'NOT_FOUND: tugasan peranan tidak wujud' using errcode = 'P0002'; end if;
  if v.user_id = auth.uid() then
    raise exception 'SELF_ASSIGNMENT: tidak boleh menukar peranan sendiri' using errcode = '42501';
  end if;
  select code into v_code from public.roles where id = v.role_id;
  if v_code = 'SUPER_ADMIN' and not app.has_permission('role.manage') then
    raise exception 'FORBIDDEN: hanya Super Admin boleh menarik balik SUPER_ADMIN' using errcode = '42501';
  end if;
  delete from public.user_roles where id = p_user_role_id;
  perform app.write_audit('REVOKE_ROLE', 'users', v.user_id, jsonb_build_object('role', v_code, 'scope', v.scope_type), p_reason);
end $$;

create or replace function public.set_user_active(p_user_id uuid, p_active boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform app.require_permission('user.manage');
  if p_user_id = auth.uid() then
    raise exception 'SELF_ASSIGNMENT: tidak boleh menyahaktifkan akaun sendiri' using errcode = '42501';
  end if;
  update public.users set is_active = p_active
   where id = p_user_id and company_id = app.current_company_id();
  if not found then raise exception 'NOT_FOUND: pengguna tidak wujud' using errcode = 'P0002'; end if;
  perform app.write_audit(case when p_active then 'ACTIVATE_USER' else 'DEACTIVATE_USER' end, 'users', p_user_id, null, p_reason);
end $$;

-- Profil sendiri: hanya nama paparan & bahasa
create or replace function public.update_my_profile(p_display_name text, p_locale text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_locale not in ('ms', 'en') or length(trim(coalesce(p_display_name, ''))) = 0 then
    raise exception 'VALIDATION: nama atau bahasa tidak sah' using errcode = '22023';
  end if;
  update public.users set display_name = trim(p_display_name), locale = p_locale where id = auth.uid();
end $$;

create or replace function public.record_login()
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.users set last_login_at = now() where id = auth.uid() and is_active;
  if found then
    perform app.write_audit('LOGIN', 'users', auth.uid(), null, null);
  end if;
end $$;

-- ---------------------------------------------------------------- hak fungsi
revoke all on all functions in schema public from public, anon;
revoke all on all functions in schema app from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on all functions in schema app to authenticated;
