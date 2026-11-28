-- =============================================================================
-- Ujian fungsi & peraturan perniagaan Fasa 1
-- =============================================================================
begin;
set local role authenticated;

-- ---------------------------------------------------------------- penomboran
select tst.login('gm');
select tst.ok(public.next_document_number('AGENT') = 'AG-0004', 'nombor ejen seterusnya mengikut corak (AG-0004)');
select tst.ok(public.next_document_number('AGENT') = 'AG-0005', 'nombor bertambah satu');
select tst.ok(public.next_document_number('WORK_ORDER') ~ '^WO-\d{6}-\d{5}$', 'corak WO-{YYYY}{MM}-{SEQ:5}');
select tst.ok(app.format_number('B{YY}{MM}{DD}-{SEQ:2}', 7, timestamptz '2026-11-28 10:00+08') = 'B261128-07', 'corak batch diformat dengan betul');
select tst.ok(app.format_number('X-{SEQ:2}', 123, now()) = 'X-123', 'jujukan melebihi lebar tidak dipotong');
select tst.throws($$select public.next_document_number('TIADA')$$, 'NO_SEQUENCE', 'jenis dokumen tanpa corak ditolak');
select tst.login('other');
select tst.ok(public.next_document_number('AGENT') = 'AG-0001', 'penomboran berasingan bagi setiap syarikat');

-- Set semula bulanan: tempoh lama → bermula semula dari 1
reset role;
update number_sequences set period_key = '200001', next_value = 77 where doc_type = 'WORK_ORDER' and company_id = (select id from companies where code = 'DEMO');
set local role authenticated;
select tst.login('gm');
select tst.ok(public.next_document_number('WORK_ORDER') like '%-00001', 'jujukan bulanan bermula semula pada bulan baharu');

-- ---------------------------------------------------------------- tugasan peranan
select tst.login('gm');
select tst.throws($$select public.assign_user_role(tst.uid('noroles'), 'QC_OFFICER')$$, 'user.manage', 'GM tanpa user.manage tidak boleh memberi peranan');

select tst.login('admin');
select tst.throws($$select public.assign_user_role(tst.uid('admin'), 'CEO')$$, 'SELF_ASSIGNMENT', 'tidak boleh menukar peranan sendiri');
select tst.throws($$select public.assign_user_role(tst.uid('agent1'), 'GM')$$, 'INVALID_ROLE', 'pengguna portal tidak boleh memegang peranan staf');
select tst.throws($$select public.assign_user_role(tst.uid('noroles'), 'AGENT', 'OWN_ACCOUNT')$$, 'INVALID_ROLE', 'peranan AGENT hanya untuk pengguna jenis AGENT');
select tst.throws($$select public.assign_user_role(tst.uid('noroles'), 'DEPT_MANAGER', 'DEPARTMENT', gen_random_uuid())$$, 'INVALID_SCOPE', 'skop jabatan mesti wujud');
select tst.ok(public.assign_user_role(tst.uid('noroles'), 'DEPT_SUPERVISOR', 'DEPARTMENT', (select id from departments where code = 'PACK')) is not null,
  'Super Admin boleh memberi peranan berskop jabatan');
select tst.login('noroles');
select tst.ok((select count(*) from employees) = 1, 'skop jabatan berkuat kuasa serta-merta (1 pekerja Pembungkusan)');

-- Pemegang user.manage tanpa role.manage tidak boleh mencipta Super Admin baharu
select tst.login('admin');
reset role;
insert into roles (code, name) values ('USER_ADMIN', 'Pentadbir pengguna (ujian)');
insert into role_permissions select r.id, p.id from roles r, permissions p where r.code = 'USER_ADMIN' and p.code in ('user.view', 'user.manage');
insert into user_roles (user_id, role_id) select tst.uid('hr'), id from roles where code = 'USER_ADMIN';
set local role authenticated;
select tst.login('hr');
select tst.throws($$select public.assign_user_role(tst.uid('noroles'), 'SUPER_ADMIN')$$, 'SUPER_ADMIN', 'tanpa role.manage tidak boleh memberi SUPER_ADMIN');
select tst.ok(public.assign_user_role(tst.uid('noroles'), 'QC_OFFICER') is not null, 'pentadbir pengguna boleh memberi peranan biasa');

-- Peranan tamat tempoh tidak memberi akses
select tst.login('admin');
reset role;
update user_roles set valid_to = current_date - 1, valid_from = current_date - 10
 where user_id = tst.uid('ceo');
set local role authenticated;
select tst.login('ceo');
select tst.ok((select count(*) from items) = 0, 'peranan yang tamat tempoh tidak memberi akses');

-- Pengguna dinyahaktifkan kehilangan akses
select tst.login('admin');
select public.set_user_active(tst.uid('fn'), false, 'Berhenti kerja');
select tst.login('fn');
select tst.ok((select count(*) from items) = 0, 'pengguna tidak aktif kehilangan semua akses');
select tst.login('admin');
select tst.throws($$select public.set_user_active(tst.uid('admin'), false)$$, 'SELF_ASSIGNMENT', 'tidak boleh menyahaktifkan akaun sendiri');

-- Peranan sistem dilindungi
reset role;
select tst.throws($$delete from roles where code = 'GM'$$, 'SYSTEM_ROLE', 'peranan sistem tidak boleh dipadam');
select tst.throws($$update roles set code = 'GMX' where code = 'GM'$$, 'SYSTEM_ROLE', 'kod peranan sistem tidak boleh ditukar');
set local role authenticated;

-- Profil sendiri
select tst.login('op');
select public.update_my_profile('Operator Satu', 'en');
select tst.ok((select display_name || '/' || locale from users where id = tst.uid('op')) = 'Operator Satu/en', 'pengguna boleh mengubah profil sendiri');
select tst.ok(tst.affected($$update users set user_type = 'AGENT' where id = tst.uid('op')$$) = 0, 'pengguna tidak boleh mengubah baris pengguna sendiri secara terus');

-- Tetapan
select tst.ok(public.get_setting('inventory.expiry_alert_days') = '[90, 60, 30]'::jsonb, 'get_setting memulangkan nilai lalai');

-- ---------------------------------------------------------------- kekangan data induk
select tst.login('admin');
select tst.throws($$insert into items (item_code, name, item_type, base_uom_id) select 'RM-A', 'Pendua', 'RAW', id from units_of_measure where code = 'KG'$$,
  'items_company_id_item_code_key', 'kod SKU mesti unik');
select tst.throws($$insert into items (item_code, name, item_type, base_uom_id) select 'FG-X1', 'Tanpa luput', 'FINISHED', id from units_of_measure where code = 'PCS'$$,
  'items_finished_tracked', 'barang siap mesti dijejak lot & luput');
select tst.throws($$insert into items (item_code, name, item_type, base_uom_id, is_expiry_tracked) select 'RM-X1', 'Tiada shelf life', 'RAW', id, true from units_of_measure where code = 'KG'$$,
  'items_expiry_needs_shelf_life', 'item dengan luput mesti ada shelf life');
select tst.throws($$insert into items (item_code, name, item_type, base_uom_id) select 'rm lowercase', 'Kod tidak sah', 'RAW', id from units_of_measure where code = 'KG'$$,
  'items_item_code_check', 'format kod SKU disahkan');
select tst.throws($$insert into items (item_code, name, item_type, base_uom_id, min_stock, max_stock) select 'RM-X2', 'Min > max', 'RAW', id, 100, 10 from units_of_measure where code = 'KG'$$,
  'items_minmax', 'stok maksimum mesti ≥ minimum');
select tst.throws($$insert into suppliers (supplier_code, name, email) values ('SUP-X', 'Emel salah', 'bukan-emel')$$,
  'suppliers_email_check', 'emel pembekal disahkan');
select tst.throws($$insert into agents (agent_code, name, credit_limit) values ('AG-X', 'Had negatif', -1)$$,
  'agents_credit_limit_check', 'had kredit tidak boleh negatif');
select tst.throws($$insert into employees (employee_no, full_name, join_date, exit_date) values ('EMP-X', 'Tarikh salah', '2026-01-01', '2025-01-01')$$,
  'employees_check', 'tarikh keluar mesti selepas tarikh masuk');
select tst.throws($$insert into supplier_items (supplier_id, item_id, is_preferred) select s.id, i.id, true from suppliers s, items i where s.supplier_code = 'SUP-0002' and i.item_code = 'RM-A';
                    insert into supplier_items (supplier_id, item_id, is_preferred) select s.id, i.id, true from suppliers s, items i where s.supplier_code = 'SUP-0001' and i.item_code = 'RM-A'$$,
  'supplier_items_one_preferred', 'hanya satu pembekal pilihan bagi setiap bahan');

rollback;
