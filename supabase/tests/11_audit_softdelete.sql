-- =============================================================================
-- Ujian audit log & soft delete (gate F1: "setiap perubahan direkod")
-- =============================================================================
begin;
set local role authenticated;
select tst.login('admin');

-- INSERT direkod dengan pengguna & nilai selepas
insert into items (item_code, name, item_type, base_uom_id, is_expiry_tracked, shelf_life_days)
select 'FG-AUDIT-1', 'Produk audit (DEMO)', 'FINISHED', id, true, 90 from units_of_measure where code = 'PCS';
select tst.ok(exists (select 1 from audit_logs where entity_type = 'items' and action = 'INSERT'
  and after ->> 'item_code' = 'FG-AUDIT-1' and user_id = tst.uid('admin')), 'INSERT item direkod dengan pengguna');

-- UPDATE direkod dengan nilai sebelum & selepas
update items set name = 'Produk audit v2 (DEMO)' where item_code = 'FG-AUDIT-1';
select tst.ok(exists (select 1 from audit_logs where entity_type = 'items' and action = 'UPDATE'
  and before ->> 'name' = 'Produk audit (DEMO)' and after ->> 'name' = 'Produk audit v2 (DEMO)'), 'UPDATE menyimpan nilai sebelum & selepas');

-- created_by / updated_by diisi automatik
select tst.ok((select created_by from items where item_code = 'FG-AUDIT-1') = tst.uid('admin'), 'created_by diisi automatik');
select tst.ok((select updated_by from items where item_code = 'FG-AUDIT-1') = tst.uid('admin'), 'updated_by diisi automatik');

-- company_id diisi automatik & tidak boleh ditukar
select tst.ok((select company_id from items where item_code = 'FG-AUDIT-1') = (select id from companies where code = 'DEMO'), 'company_id diisi automatik');
select tst.throws($$update items set company_id = gen_random_uuid() where item_code = 'FG-AUDIT-1'$$, 'COMPANY_IMMUTABLE', 'company_id tidak boleh ditukar');

-- Soft delete direkod sebagai SOFT_DELETE dan rekod tersembunyi daripada peranan tanpa .delete
update items set deleted_at = now() where item_code = 'FG-AUDIT-1';
select tst.ok(exists (select 1 from audit_logs where entity_type = 'items' and action = 'SOFT_DELETE' and after ->> 'item_code' = 'FG-AUDIT-1'), 'soft delete direkod');
select tst.ok(exists (select 1 from items where item_code = 'FG-AUDIT-1'), 'Super Admin masih nampak rekod yang dipadam');
select tst.login('gm');
select tst.ok(not exists (select 1 from items where item_code = 'FG-AUDIT-1'), 'GM tidak nampak item yang dipadam');
select tst.login('admin');
update items set deleted_at = null where item_code = 'FG-AUDIT-1';
select tst.ok(exists (select 1 from audit_logs where entity_type = 'items' and action = 'RESTORE'), 'pemulihan direkod sebagai RESTORE');

-- Audit log tidak boleh diubah atau dipadam, walaupun oleh pemilik jadual
reset role;
select tst.throws($$update audit_logs set action = 'X' where id = (select max(id) from audit_logs)$$, 'IMMUTABLE_TABLE', 'audit log tidak boleh diubah (walaupun superuser)');
select tst.throws($$delete from audit_logs where id = (select max(id) from audit_logs)$$, 'IMMUTABLE_TABLE', 'audit log tidak boleh dipadam');
set local role authenticated;
select tst.login('admin');
select tst.throws($$insert into audit_logs (action, entity_type) values ('PALSU', 'items')$$, 'permission denied', 'pengguna tidak boleh menulis audit log palsu');

-- Kemas kini tanpa perubahan sebenar tidak menghasilkan baris audit baharu
select count(*) as n_before from audit_logs \gset
update items set name = name where item_code = 'FG-AUDIT-1';
select tst.ok((select count(*) from audit_logs) = :n_before, 'kemas kini tanpa perubahan tidak diaudit');

-- Tindakan sensitif: tugasan peranan diaudit dengan sebab
select public.assign_user_role(tst.uid('noroles'), 'QC_OFFICER', 'ALL', null, null, 'Pegawai QC baharu');
select tst.ok(exists (select 1 from audit_logs where action = 'ASSIGN_ROLE' and entity_id = tst.uid('noroles')
  and after ->> 'role' = 'QC_OFFICER' and reason = 'Pegawai QC baharu'), 'tugasan peranan diaudit dengan sebab');

-- Log masuk direkod
select tst.login('gm');
select public.record_login();
select tst.ok(exists (select 1 from audit_logs where action = 'LOGIN' and user_id = tst.uid('gm')), 'log masuk direkod');

rollback;
