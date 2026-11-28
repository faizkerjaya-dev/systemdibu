-- =============================================================================
-- Fasa 1 · Migrasi 09 · Bootstrap syarikat
-- Dipanggil SEKALI oleh skrip persediaan menggunakan service role:
--   select public.bootstrap_company('ACME', 'Syarikat Acme Sdn Bhd', '<auth user id>', 'admin@…', 'Admin');
-- Mencipta syarikat, tetapan lalai, corak penomboran, unit ukuran, saluran jualan
-- dan pengguna Super Admin pertama. Tidak boleh dipanggil oleh pengguna aplikasi.
-- =============================================================================
create or replace function public.bootstrap_company(
  p_code text, p_name text, p_admin_user_id uuid, p_admin_email text, p_admin_name text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_company uuid;
begin
  insert into public.companies (code, name) values (upper(p_code), p_name) returning id into v_company;

  -- Tetapan lalai (semua boleh diubah dalam Settings; nilai ialah placeholder yang perlu disahkan)
  insert into public.system_settings (company_id, key, value, description) values
    (v_company, 'company.fiscal_year_start_month', '1', 'Bulan mula tahun kewangan (1–12)'),
    (v_company, 'locale.default', '"ms"', 'Bahasa lalai antara muka'),
    (v_company, 'inventory.expiry_alert_days', '[90, 60, 30]', 'Ambang amaran hampir luput (hari)'),
    (v_company, 'inventory.count_tolerance_pct', '0.5', 'Toleransi varians kiraan stok (%)'),
    (v_company, 'inventory.adjustment_auto_approve_limit', '0', 'Nilai pelarasan (RM) tanpa kelulusan; 0 = semua perlu kelulusan'),
    (v_company, 'batch.number_pattern', '"B{YY}{MM}{DD}-{SEQ:2}"', 'Corak nombor batch barang siap'),
    (v_company, 'sales.agent_inactive_days', '30', 'Ejen dianggap tidak aktif selepas N hari tanpa order'),
    (v_company, 'sales.unpaid_reservation_hours', '24', 'Tempoh reservation untuk order belum bayar'),
    (v_company, 'purchase.po_approval_limits', '{"GM": 50000, "CEO": null}', 'Had nilai kelulusan PO (RM); null = tanpa had'),
    (v_company, 'kpi.score_cap', '1.2', 'Had skor KPI maksimum'),
    (v_company, 'kpi.score_floor', '0.5', 'Pencapaian di bawah nilai ini = skor 0'),
    (v_company, 'kpi.quality_gate_reject_rate', '0.05', 'Kadar tolak yang menahan penarafan operator'),
    (v_company, 'qc.require_separate_approver', 'true', 'Keputusan QC mesti diluluskan oleh orang lain');

  insert into public.number_sequences (company_id, doc_type, pattern, reset_policy) values
    (v_company, 'EMPLOYEE',      'EMP-{SEQ:4}',           'NEVER'),
    (v_company, 'SUPPLIER',      'SUP-{SEQ:4}',           'NEVER'),
    (v_company, 'CUSTOMER',      'C-{SEQ:6}',             'NEVER'),
    (v_company, 'AGENT',         'AG-{SEQ:4}',            'NEVER'),
    (v_company, 'DISTRIBUTOR',   'DS-{SEQ:3}',            'NEVER'),
    (v_company, 'WORK_ORDER',    'WO-{YYYY}{MM}-{SEQ:5}', 'MONTHLY'),
    (v_company, 'PURCHASE_REQ',  'PR-{YY}-{SEQ:5}',       'YEARLY'),
    (v_company, 'PURCHASE_ORDER','PO-{YY}-{SEQ:5}',       'YEARLY'),
    (v_company, 'GOODS_RECEIPT', 'GRN-{YY}{MM}-{SEQ:3}',  'MONTHLY'),
    (v_company, 'SALES_ORDER',   'SO-{YY}-{SEQ:6}',       'YEARLY'),
    (v_company, 'INVOICE',       'INV-{YY}-{SEQ:6}',      'YEARLY'),
    (v_company, 'NCR',           'NCR-{YY}-{SEQ:4}',      'YEARLY'),
    (v_company, 'INCIDENT',      'INC-{YY}-{SEQ:4}',      'YEARLY');

  insert into public.units_of_measure (company_id, code, name, category) values
    (v_company, 'PCS', 'Unit', 'COUNT'), (v_company, 'CTN', 'Karton', 'COUNT'),
    (v_company, 'PAK', 'Pek', 'COUNT'),  (v_company, 'BTL', 'Botol', 'COUNT'),
    (v_company, 'KG', 'Kilogram', 'MASS'), (v_company, 'G', 'Gram', 'MASS'),
    (v_company, 'L', 'Liter', 'VOLUME'),   (v_company, 'ML', 'Mililiter', 'VOLUME');
  insert into public.uom_conversions (company_id, from_uom_id, to_uom_id, factor)
  select v_company, f.id, t.id, x.factor
  from (values ('KG', 'G', 1000::numeric), ('L', 'ML', 1000::numeric)) as x(f, t, factor)
  join public.units_of_measure f on f.company_id = v_company and f.code = x.f
  join public.units_of_measure t on t.company_id = v_company and t.code = x.t;

  insert into public.sales_channels (company_id, code, name, channel_type, min_shelf_life_days) values
    (v_company, 'AGENT', 'Ejen', 'B2B', 90),
    (v_company, 'DISTRIBUTOR', 'Distributor', 'B2B', 120),
    (v_company, 'DIRECT', 'Pelanggan terus', 'B2C', 60),
    (v_company, 'TIKTOK_SHOP', 'TikTok Shop', 'MARKETPLACE', 60),
    (v_company, 'SHOPEE', 'Shopee', 'MARKETPLACE', 60),
    (v_company, 'LAZADA', 'Lazada', 'MARKETPLACE', 60),
    (v_company, 'WEBSITE', 'Laman web syarikat', 'B2C', 60);

  insert into public.users (id, company_id, user_type, email, display_name)
  values (p_admin_user_id, v_company, 'STAFF', lower(p_admin_email), p_admin_name);
  insert into public.user_roles (user_id, role_id, scope_type)
  select p_admin_user_id, id, 'ALL' from public.roles where code = 'SUPER_ADMIN';

  insert into public.audit_logs (company_id, user_id, action, entity_type, entity_id, after)
  values (v_company, p_admin_user_id, 'BOOTSTRAP', 'companies', v_company, jsonb_build_object('code', upper(p_code), 'name', p_name));
  return v_company;
end $$;

revoke all on function public.bootstrap_company(text, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.bootstrap_company(text, text, uuid, text, text) to service_role;
