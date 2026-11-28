-- =============================================================================
-- Data ujian: syarikat DEMO + persona untuk setiap peranan + syarikat kedua
-- (untuk ujian pengasingan antara syarikat). Dijalankan sebagai superuser.
-- =============================================================================
create schema if not exists tst;

-- Persona (UUID tetap supaya ujian mudah dibaca)
create table tst.persona (key text primary key, id uuid not null, email text not null);
insert into tst.persona values
  ('admin',  'a0000000-0000-0000-0000-000000000001', 'admin@demo.test'),
  ('gm',     'a0000000-0000-0000-0000-000000000002', 'gm@demo.test'),
  ('hr',     'a0000000-0000-0000-0000-000000000003', 'hr@demo.test'),
  ('dm',     'a0000000-0000-0000-0000-000000000004', 'dm@demo.test'),
  ('op',     'a0000000-0000-0000-0000-000000000005', 'op@demo.test'),
  ('wh',     'a0000000-0000-0000-0000-000000000006', 'wh@demo.test'),
  ('po',     'a0000000-0000-0000-0000-000000000007', 'po@demo.test'),
  ('sm',     'a0000000-0000-0000-0000-000000000008', 'sm@demo.test'),
  ('se',     'a0000000-0000-0000-0000-000000000009', 'se@demo.test'),
  ('fn',     'a0000000-0000-0000-0000-000000000010', 'fn@demo.test'),
  ('agent1', 'a0000000-0000-0000-0000-000000000011', 'ag1@demo.test'),
  ('agent2', 'a0000000-0000-0000-0000-000000000012', 'ag2@demo.test'),
  ('dist1',  'a0000000-0000-0000-0000-000000000013', 'ds1@demo.test'),
  ('ceo',    'a0000000-0000-0000-0000-000000000014', 'ceo@demo.test'),
  ('other',  'b0000000-0000-0000-0000-000000000001', 'admin@other.test'),
  ('noroles','a0000000-0000-0000-0000-000000000015', 'baru@demo.test');
insert into auth.users (id, email) select id, email from tst.persona;

select public.bootstrap_company('DEMO', 'Syarikat Demo Sdn Bhd', (select id from tst.persona where key = 'admin'), 'admin@demo.test', 'Admin Demo');
select public.bootstrap_company('OTHER', 'Syarikat Lain Sdn Bhd', (select id from tst.persona where key = 'other'), 'admin@other.test', 'Admin Lain');

\ir ../seed/demo_data.sql

-- Pengguna & peranan
do $$
declare
  c uuid := (select id from public.companies where code = 'DEMO');
  function_role record;
  p record;
begin
  for p in select * from tst.persona where key not in ('admin', 'other') loop
    insert into public.users (id, company_id, user_type, email, display_name, employee_id, agent_id, distributor_id)
    values (p.id, c,
      case when p.key like 'agent%' then 'AGENT'::user_type when p.key like 'dist%' then 'DISTRIBUTOR'::user_type else 'STAFF'::user_type end,
      p.email, initcap(p.key) || ' (DEMO)',
      case p.key when 'op' then (select id from public.employees where company_id = c and employee_no = 'EMP-0003')
                 when 'se' then (select id from public.employees where company_id = c and employee_no = 'EMP-0009')
                 when 'dm' then (select id from public.employees where company_id = c and employee_no = 'EMP-0001')
                 when 'hr' then (select id from public.employees where company_id = c and employee_no = 'EMP-0011') end,
      case p.key when 'agent1' then (select id from public.agents where company_id = c and agent_code = 'AG-0001')
                 when 'agent2' then (select id from public.agents where company_id = c and agent_code = 'AG-0002') end,
      case p.key when 'dist1' then (select id from public.distributors where company_id = c and distributor_code = 'DS-001') end);
  end loop;

  insert into public.user_roles (user_id, role_id, scope_type, scope_id)
  select pe.id, r.id, x.scope::scope_type,
         case x.scope when 'DEPARTMENT' then (select id from public.departments where company_id = c and code = 'PROC')
                      when 'WAREHOUSE' then (select id from public.warehouses where company_id = c and code = 'MAIN') end
  from (values
    ('gm', 'GM', 'ALL'), ('ceo', 'CEO', 'ALL'), ('hr', 'HR_OFFICER', 'ALL'),
    ('dm', 'DEPT_MANAGER', 'DEPARTMENT'), ('op', 'PRODUCTION_OPERATOR', 'ASSIGNED'),
    ('wh', 'WAREHOUSE_STAFF', 'WAREHOUSE'), ('po', 'PROCUREMENT_OFFICER', 'ALL'),
    ('sm', 'SALES_MANAGER', 'ALL'), ('se', 'SALES_EXECUTIVE', 'ASSIGNED'), ('fn', 'FINANCE_OFFICER', 'ALL'),
    ('agent1', 'AGENT', 'OWN_ACCOUNT'), ('agent2', 'AGENT', 'OWN_ACCOUNT'), ('dist1', 'DISTRIBUTOR', 'OWN_ACCOUNT')
  ) as x(persona, role, scope)
  join tst.persona pe on pe.key = x.persona
  join public.roles r on r.code = x.role;
end $$;

-- ---------------------------------------------------------------- pembantu ujian
create or replace function tst.uid(p_key text) returns uuid language sql stable as
  $$ select id from tst.persona where key = p_key $$;

-- Tukar identiti (gunakan dengan: set role authenticated; select tst.login('gm');)
create or replace function tst.login(p_key text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', (select id::text from tst.persona where key = p_key), false) $$;

create or replace function tst.ok(p_cond boolean, p_name text) returns text language sql as
  $$ select case when coalesce(p_cond, false) then 'ok - ' else 'not ok - ' end || p_name $$;

-- Lulus jika SQL menghasilkan ralat yang mengandungi p_pattern
create or replace function tst.throws(p_sql text, p_pattern text, p_name text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'not ok - ' || p_name || ' (tiada ralat)';
exception when others then
  if sqlerrm ilike '%' || p_pattern || '%' then return 'ok - ' || p_name; end if;
  return 'not ok - ' || p_name || ' (ralat lain: ' || sqlerrm || ')';
end $$;

-- Bilangan baris yang terjejas oleh UPDATE (RLS menapis baris secara senyap)
create or replace function tst.affected(p_sql text) returns int language plpgsql as $$
declare n int;
begin
  execute p_sql; get diagnostics n = row_count; return n;
end $$;

-- Pembantu SECURITY DEFINER: id rujukan yang tidak kelihatan kepada persona (untuk cubaan akses haram)
create or replace function tst.company_id(p_code text) returns uuid language sql stable security definer as
  $$ select id from public.companies where code = p_code $$;
create or replace function tst.uom_id(p_company text, p_code text) returns uuid language sql stable security definer as
  $$ select u.id from public.units_of_measure u join public.companies c on c.id = u.company_id where c.code = p_company and u.code = p_code $$;

grant usage on schema tst to authenticated;
grant select on tst.persona to authenticated;
grant execute on all functions in schema tst to authenticated;
