-- =============================================================================
-- Ujian RLS & kebenaran mengikut peranan (gate F1: "setiap peranan hanya
-- nampak data yang dibenarkan")
-- =============================================================================
begin;
set local role authenticated;

-- ---------------------------------------------------------------- pengasingan syarikat
select tst.login('other');
select tst.ok((select count(*) from items) = 0, 'syarikat lain tidak nampak item syarikat DEMO');
select tst.ok((select count(*) from employees) = 0, 'syarikat lain tidak nampak pekerja syarikat DEMO');
select tst.ok((select count(*) from companies) = 1 and (select code from companies) = 'OTHER', 'pengguna hanya nampak syarikat sendiri');
select tst.throws($$insert into items (company_id, item_code, name, item_type, base_uom_id)
  values (tst.company_id('DEMO'), 'X-1', 'X', 'RAW', tst.uom_id('DEMO', 'KG'))$$,
  'row-level security', 'tidak boleh menulis ke syarikat lain melalui company_id palsu');

-- ---------------------------------------------------------------- tanpa peranan
select tst.login('noroles');
select tst.ok((select count(*) from items) = 0, 'pengguna tanpa peranan tidak nampak item');
select tst.ok((select count(*) from users) = 1, 'pengguna tanpa peranan hanya nampak profil sendiri');

-- ---------------------------------------------------------------- portal ejen
select tst.login('agent1');
select tst.ok((select count(*) from agents) = 1 and (select agent_code from agents) = 'AG-0001', 'ejen hanya nampak akaun ejen sendiri');
select tst.ok((select count(*) from distributors) = 0, 'ejen tidak nampak distributor');
select tst.ok((select count(*) from items) = 3 and not exists (select 1 from items where item_type <> 'FINISHED'), 'ejen hanya nampak katalog barang siap aktif');
select tst.ok((select count(*) from employees) = 0, 'ejen tidak nampak pekerja');
select tst.ok((select count(*) from suppliers) = 0, 'ejen tidak nampak pembekal');
select tst.ok((select count(*) from audit_logs) = 0, 'ejen tidak nampak audit log');
select tst.ok(tst.affected($$update agents set credit_limit = 999999$$) = 0, 'ejen tidak boleh menaikkan had kredit sendiri');
select tst.throws($$insert into items (item_code, name, item_type, base_uom_id) values ('HACK-1', 'x', 'RAW', tst.uom_id('DEMO', 'KG'))$$,
  'row-level security', 'ejen tidak boleh mencipta item');

select tst.login('agent2');
select tst.ok((select agent_code from agents) = 'AG-0002', 'ejen 2 hanya nampak AG-0002');

select tst.login('dist1');
select tst.ok((select count(*) from distributors) = 1 and (select distributor_code from distributors) = 'DS-001', 'distributor hanya nampak akaun sendiri');
select tst.ok((select count(*) from agents) = 0, 'distributor tidak nampak ejen');

-- ---------------------------------------------------------------- jualan
select tst.login('se');
select tst.ok((select string_agg(agent_code, ',' order by agent_code) from agents) = 'AG-0001,AG-0003', 'sales executive hanya nampak ejen yang ditugaskan');
select tst.ok((select string_agg(distributor_code, ',') from distributors) = 'DS-001', 'sales executive hanya nampak distributor yang ditugaskan');
select tst.ok(tst.affected($$update agents set phone = '012-0000000' where agent_code = 'AG-0002'$$) = 0, 'sales executive tidak boleh mengubah ejen orang lain');
select tst.ok(tst.affected($$update agents set phone = '012-1111111' where agent_code = 'AG-0001'$$) = 1, 'sales executive boleh mengubah ejen sendiri');
select tst.throws($$update agents set credit_limit = 50000 where agent_code = 'AG-0001'$$, 'agent.approve', 'sales executive tidak boleh mengubah had kredit');

select tst.login('sm');
select tst.ok((select count(*) from agents) = 3, 'sales manager nampak semua ejen');
select tst.ok(tst.affected($$update agents set credit_limit = 25000 where agent_code = 'AG-0001'$$) = 1, 'sales manager boleh mengubah had kredit (agent.approve)');
select tst.ok((select count(*) from employees) = 0, 'sales manager tidak nampak senarai pekerja');

-- ---------------------------------------------------------------- jabatan & HR
select tst.login('dm');
select tst.ok((select count(*) from employees) = 4, 'department manager nampak pekerja jabatan sendiri sahaja (4)');
select tst.ok(not exists (select 1 from employees e join departments d on d.id = e.department_id where d.code <> 'PROC'), 'tiada pekerja jabatan lain');
select tst.throws($$insert into employees (employee_no, full_name, department_id) select 'EMP-9001', 'Salah jabatan', id from departments where code = 'PACK'$$,
  'row-level security', 'department manager tidak boleh menambah pekerja ke jabatan lain');
select tst.ok(tst.affected($$insert into employees (employee_no, full_name, department_id) select 'EMP-9002', 'Operator baharu (DEMO)', id from departments where code = 'PROC'$$) = 1,
  'department manager boleh menambah pekerja ke jabatan sendiri');

select tst.login('op');
select tst.ok((select count(*) from employees) = 1 and (select employee_no from employees) = 'EMP-0003', 'operator hanya nampak rekod pekerja sendiri');
select tst.ok(tst.affected($$update items set name = 'Diubah operator'$$) = 0, 'operator tidak boleh mengubah item');

select tst.login('hr');
select tst.ok((select count(*) from employees) >= 11, 'HR nampak semua pekerja');
select tst.ok((select count(*) from agents) = 0, 'HR tidak nampak ejen');

-- ---------------------------------------------------------------- pembelian & gudang
select tst.login('po');
select tst.ok(tst.affected($$insert into suppliers (supplier_code, name) values ('SUP-0099', 'Pembekal Baharu (DEMO)')$$) = 1, 'procurement boleh mencipta pembekal');
select tst.throws($$update suppliers set deleted_at = now() where supplier_code = 'SUP-0099'$$, 'supplier.delete', 'procurement tidak boleh memadam pembekal');

select tst.login('wh');
select tst.ok((select count(*) from warehouse_locations) = 8, 'warehouse staff nampak lokasi gudang');
select tst.throws($$insert into suppliers (supplier_code, name) values ('SUP-0100', 'x')$$, 'row-level security', 'warehouse staff tidak boleh mencipta pembekal');

-- ---------------------------------------------------------------- pengurusan
select tst.login('ceo');
select tst.ok((select count(*) from items) = 8 and (select count(*) from agents) = 3, 'CEO nampak semua data induk');
select tst.ok(tst.affected($$update items set name = 'CEO ubah'$$) = 0, 'CEO (baca sahaja) tidak boleh mengubah item');
select tst.ok((select count(*) from audit_logs) > 0, 'CEO boleh membaca audit log');

-- ---------------------------------------------------------------- tetapan & peranan
select tst.login('gm');
select tst.ok(tst.affected($$update system_settings set value = '[30]' where key = 'inventory.expiry_alert_days'$$) = 0, 'GM tidak boleh mengubah Settings (settings.manage)');
select tst.throws($$insert into role_permissions select r.id, p.id from roles r, permissions p where r.code = 'GM' and p.code = 'role.manage'$$,
  'row-level security', 'GM tidak boleh memberi diri kebenaran role.manage');

select tst.login('admin');
select tst.ok(tst.affected($$update system_settings set value = '[90, 60, 30, 14]' where key = 'inventory.expiry_alert_days'$$) = 1, 'Super Admin boleh mengubah Settings');
select tst.ok((select count(*) from my_permissions()) >= 60, 'my_permissions() memulangkan kebenaran Super Admin');

-- Pemadaman sebenar tidak dibenarkan langsung
select tst.throws($$delete from items where item_code = 'RM-C'$$, 'permission denied', 'DELETE sebenar ditolak untuk pengguna aplikasi');

rollback;
