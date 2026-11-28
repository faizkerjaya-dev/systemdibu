-- =============================================================================
-- Fasa 1 · Migrasi 06 · Row Level Security & hak akses
-- Prinsip: klien (peranan `authenticated`) hanya boleh SELECT/INSERT/UPDATE yang
-- dibenarkan oleh polisi; DELETE sebenar tidak dibenarkan (soft delete sahaja);
-- tindakan sensitif melalui fungsi SECURITY DEFINER.
-- =============================================================================

-- ---------------------------------------------------------------- hak asas
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke delete, truncate on all tables in schema public from authenticated;
grant select, insert, update on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;

-- Jadual yang hanya ditulis oleh fungsi
revoke insert, update on public.audit_logs, public.user_roles, public.permissions,
  public.number_sequences, public.companies from authenticated;
grant update on public.number_sequences to authenticated;  -- untuk Settings (polisi menapis)
revoke usage on schema app from anon;
grant usage on schema app to authenticated;

-- Aktifkan RLS pada SEMUA jadual public
do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', r.tablename);
  end loop;
end $$;

-- ---------------------------------------------------------------- polisi data induk standard
-- Lihat: syarikat sendiri + <modul>.view; rekod dipadam hanya untuk <modul>.delete
-- Cipta: <modul>.create; Kemas kini: <modul>.edit (atau .delete untuk soft delete)
create or replace function app.std_policies(p_table text, p_module text, p_has_deleted boolean default true)
returns void language plpgsql as $$
declare
  v_del text := case when p_has_deleted
                     then format(' and (deleted_at is null or app.has_permission(%L))', p_module || '.delete')
                     else '' end;
begin
  execute format('create policy %I on public.%I for select to authenticated using (company_id = app.current_company_id() and app.has_permission(%L)%s)',
                 p_table || '_select', p_table, p_module || '.view', v_del);
  execute format('create policy %I on public.%I for insert to authenticated with check (company_id = app.current_company_id() and app.has_permission(%L))',
                 p_table || '_insert', p_table, p_module || '.create');
  execute format('create policy %I on public.%I for update to authenticated using (company_id = app.current_company_id() and (app.has_permission(%L) or app.has_permission(%L))) with check (company_id = app.current_company_id())',
                 p_table || '_update', p_table, p_module || '.edit', p_module || '.delete');
end $$;

select app.std_policies('departments', 'org');
select app.std_policies('positions', 'org');
select app.std_policies('shifts', 'org');
select app.std_policies('workstations', 'org');
select app.std_policies('units_of_measure', 'item');
select app.std_policies('item_categories', 'item');
select app.std_policies('uom_conversions', 'item', false);
select app.std_policies('warehouses', 'warehouse');
select app.std_policies('warehouse_locations', 'warehouse');
select app.std_policies('suppliers', 'supplier');
select app.std_policies('supplier_items', 'supplier', false);
select app.std_policies('regions', 'sales_setup');
select app.std_policies('sales_channels', 'sales_setup', false);
select app.std_policies('customers', 'customer');

-- ---------------------------------------------------------------- items (staf + katalog portal)
create policy items_select_staff on public.items for select to authenticated using (
  company_id = app.current_company_id() and app.has_permission('item.view')
  and (deleted_at is null or app.has_permission('item.delete')));
create policy items_select_portal on public.items for select to authenticated using (
  company_id = app.current_company_id() and app.has_permission('portal.access')
  and item_type = 'FINISHED' and status = 'ACTIVE' and deleted_at is null);
create policy items_insert on public.items for insert to authenticated
  with check (company_id = app.current_company_id() and app.has_permission('item.create'));
create policy items_update on public.items for update to authenticated
  using (company_id = app.current_company_id() and (app.has_permission('item.edit') or app.has_permission('item.delete')))
  with check (company_id = app.current_company_id());

-- ---------------------------------------------------------------- employees (skop jabatan)
create or replace function app.can_see_employee(p_code text, p_department uuid, p_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select app.has_scope_all(p_code)
      or (p_department = any (app.scope_ids(p_code, 'DEPARTMENT')))
      or p_id = app.current_employee_id()
$$;

create policy employees_select on public.employees for select to authenticated using (
  company_id = app.current_company_id()
  and app.can_see_employee('employee.view', department_id, id)
  and (deleted_at is null or app.has_permission('employee.delete')));
create policy employees_insert on public.employees for insert to authenticated with check (
  company_id = app.current_company_id()
  and (app.has_scope_all('employee.create') or department_id = any (app.scope_ids('employee.create', 'DEPARTMENT'))));
create policy employees_update on public.employees for update to authenticated using (
  company_id = app.current_company_id()
  and (app.has_scope_all('employee.edit') or department_id = any (app.scope_ids('employee.edit', 'DEPARTMENT'))
       or app.has_permission('employee.delete')))
  with check (
  company_id = app.current_company_id()
  and (app.has_scope_all('employee.edit') or department_id = any (app.scope_ids('employee.edit', 'DEPARTMENT'))
       or app.has_permission('employee.delete')));

-- ---------------------------------------------------------------- ejen & distributor (ALL / ASSIGNED / akaun sendiri)
create policy agents_select on public.agents for select to authenticated using (
  company_id = app.current_company_id() and (
    (app.has_scope_all('agent.view') and (deleted_at is null or app.has_permission('agent.delete')))
    or (app.has_scope('agent.view', 'ASSIGNED') and sales_pic_employee_id = app.current_employee_id() and deleted_at is null)
    or (id = app.current_agent_id() and deleted_at is null)));
create policy agents_insert on public.agents for insert to authenticated
  with check (company_id = app.current_company_id() and app.has_permission('agent.create'));
create policy agents_update on public.agents for update to authenticated using (
  company_id = app.current_company_id() and (
    app.has_scope_all('agent.edit') or app.has_permission('agent.delete')
    or (app.has_scope('agent.edit', 'ASSIGNED') and sales_pic_employee_id = app.current_employee_id())))
  with check (company_id = app.current_company_id());

create policy distributors_select on public.distributors for select to authenticated using (
  company_id = app.current_company_id() and (
    (app.has_scope_all('distributor.view') and (deleted_at is null or app.has_permission('distributor.delete')))
    or (app.has_scope('distributor.view', 'ASSIGNED') and sales_pic_employee_id = app.current_employee_id() and deleted_at is null)
    or (id = app.current_distributor_id() and deleted_at is null)));
create policy distributors_insert on public.distributors for insert to authenticated
  with check (company_id = app.current_company_id() and app.has_permission('distributor.create'));
create policy distributors_update on public.distributors for update to authenticated using (
  company_id = app.current_company_id() and (
    app.has_scope_all('distributor.edit') or app.has_permission('distributor.delete')
    or (app.has_scope('distributor.edit', 'ASSIGNED') and sales_pic_employee_id = app.current_employee_id())))
  with check (company_id = app.current_company_id());

-- Medan kewangan ejen/distributor (had kredit, terma) hanya boleh diubah oleh pemegang <modul>.approve
create or replace function app.guard_credit_fields()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_module text := tg_argv[0];
begin
  if auth.uid() is not null
     and (new.credit_limit is distinct from old.credit_limit or new.payment_terms_days is distinct from old.payment_terms_days) then
    perform app.require_permission(v_module || '.approve');
  end if;
  return new;
end $$;
create trigger agents_credit_guard before update on public.agents
  for each row execute function app.guard_credit_fields('agent');
create trigger distributors_credit_guard before update on public.distributors
  for each row execute function app.guard_credit_fields('distributor');

-- ---------------------------------------------------------------- pengguna & peranan
create policy companies_select on public.companies for select to authenticated
  using (id = app.current_company_id());

create policy users_select on public.users for select to authenticated using (
  id = auth.uid() or (company_id = app.current_company_id() and app.has_permission('user.view')));
create policy users_insert on public.users for insert to authenticated
  with check (company_id = app.current_company_id() and app.has_permission('user.create'));
create policy users_update on public.users for update to authenticated using (
  company_id = app.current_company_id() and app.has_permission('user.edit') and id <> auth.uid())
  with check (company_id = app.current_company_id());

-- Pengguna tidak boleh mengaktifkan/menyahaktifkan atau menukar jenis dirinya sendiri
-- (polisi di atas sudah menghalang kemas kini baris sendiri; profil sendiri melalui update_my_profile()).

create policy roles_select on public.roles for select to authenticated using (app.current_company_id() is not null);
create policy roles_insert on public.roles for insert to authenticated with check (app.has_permission('role.manage'));
create policy roles_update on public.roles for update to authenticated using (app.has_permission('role.manage'));

create policy permissions_select on public.permissions for select to authenticated using (app.current_company_id() is not null);

create policy role_permissions_select on public.role_permissions for select to authenticated using (app.current_company_id() is not null);
create policy role_permissions_insert on public.role_permissions for insert to authenticated with check (app.has_permission('role.manage'));
grant delete on public.role_permissions to authenticated;   -- menarik balik kebenaran daripada peranan
create policy role_permissions_delete on public.role_permissions for delete to authenticated using (app.has_permission('role.manage'));

create policy user_roles_select on public.user_roles for select to authenticated using (
  user_id = auth.uid() or app.has_permission('user.view'));

-- ---------------------------------------------------------------- audit, tetapan, penomboran, lampiran
create policy audit_logs_select on public.audit_logs for select to authenticated using (
  company_id = app.current_company_id() and app.has_permission('audit.view'));

create policy system_settings_select on public.system_settings for select to authenticated
  using (company_id = app.current_company_id());
create policy system_settings_insert on public.system_settings for insert to authenticated
  with check (company_id = app.current_company_id() and app.has_permission('settings.manage'));
create policy system_settings_update on public.system_settings for update to authenticated
  using (company_id = app.current_company_id() and app.has_permission('settings.manage'))
  with check (company_id = app.current_company_id());

create policy number_sequences_select on public.number_sequences for select to authenticated
  using (company_id = app.current_company_id() and app.has_permission('settings.view'));
create policy number_sequences_update on public.number_sequences for update to authenticated
  using (company_id = app.current_company_id() and app.has_permission('settings.manage'))
  with check (company_id = app.current_company_id());

select app.std_policies('attachments', 'attachment');
