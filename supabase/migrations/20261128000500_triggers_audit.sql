-- =============================================================================
-- Fasa 1 · Migrasi 05 · Trigger: syarikat, updated_at, soft delete, audit log
-- =============================================================================

-- Konteks permintaan PostgREST (header) untuk audit: sebab, IP, user agent
create or replace function app.request_header(p_name text)
returns text language sql stable as $$
  select nullif(current_setting('request.headers', true), '')::json ->> p_name
$$;

create or replace function app.safe_inet(p text)
returns inet language plpgsql immutable as $$
begin
  return nullif(trim(p), '')::inet;
exception when others then
  return null;
end $$;

-- company_id diisi automatik dan tidak boleh ditukar selepas dicipta
create or replace function app.set_company()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    new.company_id := coalesce(new.company_id, app.current_company_id());
    if new.company_id is null then
      raise exception 'NO_COMPANY: pengguna tiada syarikat aktif' using errcode = '42501';
    end if;
  elsif new.company_id is distinct from old.company_id then
    raise exception 'COMPANY_IMMUTABLE: company_id tidak boleh ditukar' using errcode = '42501';
  end if;
  return new;
end $$;

-- Soft delete / pulih memerlukan kebenaran <modul>.delete.
-- Pemadaman sebenar (DELETE) tidak dibenarkan untuk pengguna aplikasi (lihat GRANT).
create or replace function app.guard_soft_delete()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_module text := tg_argv[0];
  v_old timestamptz := (to_jsonb(old) ->> 'deleted_at')::timestamptz;
  v_new timestamptz := (to_jsonb(new) ->> 'deleted_at')::timestamptz;
begin
  if auth.uid() is not null and (v_old is distinct from v_new) then
    perform app.require_permission(v_module || '.delete');
  end if;
  return new;
end $$;

-- Audit setiap INSERT / UPDATE / DELETE (nilai sebelum & selepas)
create or replace function app.audit_row()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_before jsonb;
  v_after  jsonb;
  v_action text := tg_op;
  v_id     uuid;
  v_company uuid;
begin
  if tg_op in ('UPDATE', 'DELETE') then v_before := to_jsonb(old); end if;
  if tg_op in ('INSERT', 'UPDATE') then v_after  := to_jsonb(new); end if;

  if tg_op = 'UPDATE' then
    -- abaikan kemas kini yang hanya mengubah cap masa
    if (v_before - 'updated_at' - 'updated_by') = (v_after - 'updated_at' - 'updated_by') then
      return new;
    end if;
    if v_before ->> 'deleted_at' is null and v_after ->> 'deleted_at' is not null then
      v_action := 'SOFT_DELETE';
    elsif v_before ->> 'deleted_at' is not null and v_after ->> 'deleted_at' is null then
      v_action := 'RESTORE';
    end if;
  end if;

  v_id := coalesce(v_after ->> 'id', v_before ->> 'id')::uuid;
  v_company := coalesce(v_after ->> 'company_id', v_before ->> 'company_id')::uuid;

  insert into public.audit_logs (company_id, user_id, action, entity_type, entity_id, before, after, reason, ip_address, user_agent)
  values (
    coalesce(v_company, app.current_company_id()),
    auth.uid(), v_action, tg_table_name, v_id, v_before, v_after,
    app.request_header('x-audit-reason'),
    app.safe_inet(split_part(coalesce(app.request_header('x-forwarded-for'), ''), ',', 1)),
    app.request_header('user-agent')
  );
  return coalesce(new, old);
end $$;

-- Rekod tindakan sensitif yang bukan perubahan baris (LOGIN, ASSIGN_ROLE, …)
create or replace function app.write_audit(p_action text, p_entity text, p_id uuid, p_after jsonb, p_reason text default null)
returns void language sql security definer set search_path = public, pg_temp as $$
  insert into public.audit_logs (company_id, user_id, action, entity_type, entity_id, after, reason)
  values (app.current_company_id(), auth.uid(), p_action, p_entity, p_id, p_after, p_reason)
$$;

-- ---------------------------------------------------------------- pasang trigger
-- Peta jadual → modul kebenaran (untuk soft delete)
do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('departments', 'org'), ('positions', 'org'), ('shifts', 'org'), ('workstations', 'org'),
      ('employees', 'employee'),
      ('units_of_measure', 'item'), ('item_categories', 'item'), ('items', 'item'),
      ('warehouses', 'warehouse'), ('warehouse_locations', 'warehouse'),
      ('suppliers', 'supplier'),
      ('regions', 'sales_setup'),
      ('customers', 'customer'), ('agents', 'agent'), ('distributors', 'distributor'),
      ('attachments', 'attachment')
    ) as t(tbl, module)
  loop
    execute format('create trigger %I before update on public.%I for each row execute function app.guard_soft_delete(%L)',
                   r.tbl || '_soft_delete', r.tbl, r.module);
  end loop;

  -- company_id automatik pada setiap jadual yang mempunyai lajur itu (kecuali users & audit)
  for r in
    select c.table_name as tbl
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name = 'company_id'
      and c.table_name not in ('audit_logs', 'users', 'companies')
  loop
    execute format('create trigger %I before insert or update on public.%I for each row execute function app.set_company()',
                   r.tbl || '_company', r.tbl);
  end loop;

  -- updated_at / updated_by pada setiap jadual yang mempunyai updated_at
  for r in
    select c.table_name as tbl
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name = 'updated_at'
  loop
    execute format('create trigger %I before update on public.%I for each row execute function app.set_updated()',
                   r.tbl || '_updated', r.tbl);
  end loop;

  -- created_by automatik
  for r in
    select c.table_name as tbl
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name = 'created_by'
  loop
    execute format('alter table public.%I alter column created_by set default auth.uid()', r.tbl);
  end loop;

  -- audit pada semua jadual perniagaan Fasa 1
  for r in
    select t.table_name as tbl
    from information_schema.tables t
    where t.table_schema = 'public' and t.table_type = 'BASE TABLE'
      and t.table_name not in ('audit_logs', 'number_sequences')
  loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function app.audit_row()',
                   r.tbl || '_audit', r.tbl);
  end loop;
end $$;

-- Peranan sistem tidak boleh dipadam atau ditukar kodnya
create or replace function app.protect_system_role()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and old.is_system then
    raise exception 'SYSTEM_ROLE: peranan sistem % tidak boleh dipadam', old.code using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and old.is_system and (new.code <> old.code or not new.is_system) then
    raise exception 'SYSTEM_ROLE: kod peranan sistem % tidak boleh ditukar', old.code using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end $$;
create trigger roles_protect_system before update or delete on public.roles
  for each row execute function app.protect_system_role();
