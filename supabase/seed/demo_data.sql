-- =============================================================================
-- DEMO DATA · untuk persekitaran dev/staging SAHAJA (bukan production)
-- Semua nama ditanda "(DEMO)". Jalankan sebagai service role selepas
-- public.bootstrap_company('DEMO', …). Gantikan dengan data sebenar melalui
-- import pukal sebelum go-live.
-- =============================================================================
do $$
declare
  c uuid := (select id from public.companies where code = 'DEMO');
  u_kg uuid; u_pcs uuid; u_g uuid;
  w uuid;
  r_utara uuid; r_tengah uuid; r_selatan uuid;
begin
  if c is null then raise exception 'Syarikat DEMO belum dibootstrap'; end if;
  select id into u_kg  from public.units_of_measure where company_id = c and code = 'KG';
  select id into u_g   from public.units_of_measure where company_id = c and code = 'G';
  select id into u_pcs from public.units_of_measure where company_id = c and code = 'PCS';

  insert into public.departments (company_id, code, name, is_production, sort_order) values
    (c, 'RCV',  'Penerimaan bahan (DEMO)', true, 1),
    (c, 'PREP', 'Penyediaan (DEMO)', true, 2),
    (c, 'PROC', 'Pemprosesan (DEMO)', true, 3),
    (c, 'MIX',  'Pengadunan (DEMO)', true, 4),
    (c, 'PACK', 'Pembungkusan (DEMO)', true, 5),
    (c, 'QC',   'Kawalan Kualiti (DEMO)', false, 6),
    (c, 'WH',   'Gudang (DEMO)', false, 7),
    (c, 'PUR',  'Pembelian (DEMO)', false, 8),
    (c, 'SAL',  'Jualan (DEMO)', false, 9),
    (c, 'FIN',  'Kewangan (DEMO)', false, 10),
    (c, 'HR',   'Sumber Manusia (DEMO)', false, 11);

  insert into public.shifts (company_id, name, start_time, end_time, break_minutes) values
    (c, 'Pagi', '07:00', '15:00', 60), (c, 'Petang', '15:00', '23:00', 60), (c, 'Malam', '23:00', '07:00', 60);

  insert into public.employees (company_id, employee_no, full_name, department_id, employment_status, join_date)
  select c, x.no, x.name, d.id, 'PERMANENT', date '2024-01-02'
  from (values
    ('EMP-0001', 'Pengurus Pemprosesan (DEMO)', 'PROC'),
    ('EMP-0002', 'Penyelia Pemprosesan (DEMO)', 'PROC'),
    ('EMP-0003', 'Operator Demo 01', 'PROC'),
    ('EMP-0004', 'Operator Demo 02', 'PROC'),
    ('EMP-0005', 'Operator Demo 03', 'PREP'),
    ('EMP-0006', 'Operator Demo 04', 'PACK'),
    ('EMP-0007', 'Pegawai QC (DEMO)', 'QC'),
    ('EMP-0008', 'Staf Gudang (DEMO)', 'WH'),
    ('EMP-0009', 'Eksekutif Jualan A (DEMO)', 'SAL'),
    ('EMP-0010', 'Eksekutif Jualan B (DEMO)', 'SAL'),
    ('EMP-0011', 'Pegawai HR (DEMO)', 'HR')
  ) as x(no, name, dept)
  join public.departments d on d.company_id = c and d.code = x.dept;
  update public.number_sequences set next_value = 12 where company_id = c and doc_type = 'EMPLOYEE';
  update public.employees e set supervisor_id = (select id from public.employees where company_id = c and employee_no = 'EMP-0002')
   where company_id = c and employee_no in ('EMP-0003', 'EMP-0004');

  insert into public.items (company_id, item_code, name, item_type, base_uom_id, is_lot_tracked, is_expiry_tracked, shelf_life_days, min_sell_shelf_life_days, reorder_level, reorder_qty, storage_condition) values
    (c, 'RM-A',        'Bahan asas A (DEMO)', 'RAW', u_kg, true, true, 365, null, 500, 1000, 'Kering, < 30 °C'),
    (c, 'RM-B',        'Perisa B (DEMO)',     'RAW', u_kg, true, true, 180, null, 50, 100, 'Sejuk, 2–8 °C'),
    (c, 'RM-C',        'Pengawet C (DEMO)',   'RAW', u_g,  true, true, 540, null, 2000, 5000, 'Kering'),
    (c, 'PK-01',       'Botol 500g (DEMO)',   'PACKAGING', u_pcs, true, false, null, null, 2000, 10000, null),
    (c, 'PK-02',       'Label 500g (DEMO)',   'PACKAGING', u_pcs, true, false, null, null, 2000, 10000, null),
    (c, 'FG-DEMO-001', 'Produk Demo A 500g',  'FINISHED', u_pcs, true, true, 120, 60, 1000, 3000, 'Suhu bilik'),
    (c, 'FG-DEMO-002', 'Produk Demo B 250g',  'FINISHED', u_pcs, true, true, 180, 60, 800, 2000, 'Suhu bilik'),
    (c, 'FG-DEMO-003', 'Produk Demo C 1kg',   'FINISHED', u_pcs, true, true, 365, 90, 300, 1000, 'Suhu bilik');

  insert into public.warehouses (company_id, code, name, type) values (c, 'MAIN', 'Gudang Utama (DEMO)', 'MAIN') returning id into w;
  insert into public.warehouse_locations (company_id, warehouse_id, code, zone, location_type) values
    (c, w, 'RCV-01', 'Penerimaan', 'RECEIVING'),
    (c, w, 'Q-RM',   'Kuarantin',  'QUARANTINE'),
    (c, w, 'Q-FG',   'Kuarantin',  'QUARANTINE'),
    (c, w, 'A-01-01', 'Zon A', 'STORAGE'), (c, w, 'A-01-02', 'Zon A', 'STORAGE'),
    (c, w, 'B-01-01', 'Zon B', 'STORAGE'),
    (c, w, 'PICK-01', 'Picking', 'PICKING'),
    (c, w, 'DOCK-D2', 'Penghantaran', 'DISPATCH');

  insert into public.suppliers (company_id, supplier_code, name, contact_person, phone, payment_terms_days, lead_time_days) values
    (c, 'SUP-0001', 'Pembekal Demo Sdn Bhd', 'Encik Demo', '03-0000 0001', 30, 7),
    (c, 'SUP-0002', 'Pembekal Demo 2 Enterprise', 'Puan Demo', '04-0000 0002', 45, 14);
  update public.number_sequences set next_value = 3 where company_id = c and doc_type = 'SUPPLIER';

  insert into public.regions (company_id, name, state) values (c, 'Utara', 'Kedah') returning id into r_utara;
  insert into public.regions (company_id, name, state) values (c, 'Tengah', 'Selangor') returning id into r_tengah;
  insert into public.regions (company_id, name, state) values (c, 'Selatan', 'Johor') returning id into r_selatan;

  insert into public.agents (company_id, agent_code, name, region_id, sales_pic_employee_id, agent_type, pricing_tier, credit_limit, payment_terms_days, status) values
    (c, 'AG-0001', 'Ejen Demo 01 (Kedah)', r_utara,  (select id from public.employees where company_id = c and employee_no = 'EMP-0009'), 'Stokis', 'GOLD', 20000, 30, 'ACTIVE'),
    (c, 'AG-0002', 'Ejen Demo 02 (Selangor)', r_tengah, (select id from public.employees where company_id = c and employee_no = 'EMP-0010'), 'Stokis', 'SILVER', 10000, 30, 'ACTIVE'),
    (c, 'AG-0003', 'Ejen Demo 03 (Johor)', r_selatan, (select id from public.employees where company_id = c and employee_no = 'EMP-0009'), 'Dropship', 'STANDARD', 0, 0, 'PENDING');
  update public.number_sequences set next_value = 4 where company_id = c and doc_type = 'AGENT';

  insert into public.distributors (company_id, distributor_code, company_name, contact_person, region_id, territory, credit_limit, payment_terms_days, sales_pic_employee_id) values
    (c, 'DS-001', 'Distributor Demo Utara Sdn Bhd', 'Pengurus Demo', r_utara, 'Kedah, Perlis, Pulau Pinang', 100000, 60, (select id from public.employees where company_id = c and employee_no = 'EMP-0009')),
    (c, 'DS-002', 'Distributor Demo Selatan Sdn Bhd', 'Pengurus Demo', r_selatan, 'Johor, Melaka', 80000, 45, (select id from public.employees where company_id = c and employee_no = 'EMP-0010'));
  update public.number_sequences set next_value = 3 where company_id = c and doc_type = 'DISTRIBUTOR';

  insert into public.customers (company_id, customer_no, name, customer_type, region_id) values
    (c, 'C-000001', 'Pelanggan Demo 01', 'INDIVIDUAL', r_tengah),
    (c, 'C-000002', 'Kedai Runcit Demo', 'BUSINESS', r_utara);
  update public.number_sequences set next_value = 3 where company_id = c and doc_type = 'CUSTOMER';
end $$;
