/**
 * Definisi data induk Fasa 1 (sumber tunggal untuk senarai, borang, validasi,
 * import dan API). Tulen: tiada import luar, supaya boleh diuji tanpa pakej.
 *
 * Setiap entiti memetakan kepada satu jadual Supabase. Kebenaran mengikut
 * corak `<permission>.view|create|edit|delete|export|import` yang sama dengan
 * katalog dalam migrasi 08.
 */

export type FieldKind = 'text' | 'textarea' | 'email' | 'phone' | 'code' | 'number' | 'integer' | 'money' | 'boolean' | 'date' | 'time' | 'enum' | 'ref';

export interface FieldDef {
  name: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  /** Pilihan untuk enum: [nilai, label] */
  options?: ReadonlyArray<readonly [string, string]>;
  /** Rujukan ke entiti lain (FK) */
  ref?: { entity: EntityKey; labelColumn: string };
  min?: number;
  max?: number;
  maxLength?: number;
  /** Corak (regex) untuk kod */
  pattern?: string;
  patternHint?: string;
  help?: string;
  /** Papar dalam jadual senarai */
  list?: boolean;
  /** Hanya boleh diubah oleh pemegang <permission>.approve */
  approveOnly?: boolean;
  /** Tidak boleh diubah selepas dicipta (cth. kod) */
  immutable?: boolean;
  defaultValue?: string | number | boolean;
}

export type EntityKey =
  | 'departments' | 'positions' | 'shifts' | 'workstations' | 'employees'
  | 'units' | 'item-categories' | 'items'
  | 'warehouses' | 'locations' | 'suppliers'
  | 'regions' | 'sales-channels' | 'customers' | 'agents' | 'distributors';

export interface EntityDef {
  key: EntityKey;
  table: string;
  title: string;
  singular: string;
  group: 'Organisasi' | 'Produk' | 'Gudang' | 'Pembelian' | 'Jualan';
  permission: string;
  /** Lajur kod unik (dipaparkan dahulu, dicari) */
  codeField?: string;
  labelField: string;
  searchFields: string[];
  defaultSort: string;
  /** Jenis dokumen untuk nombor automatik jika kod dibiarkan kosong */
  numberSequence?: string;
  softDelete: boolean;
  fields: FieldDef[];
}

const STATUS_ACTIVE: ReadonlyArray<readonly [string, string]> = [['ACTIVE', 'Aktif'], ['INACTIVE', 'Tidak aktif']];
const PARTNER_STATUS: ReadonlyArray<readonly [string, string]> = [
  ['PENDING', 'Menunggu'], ['ACTIVE', 'Aktif'], ['ON_HOLD', 'Ditahan'], ['SUSPENDED', 'Digantung'], ['INACTIVE', 'Tidak aktif'],
];
const CODE = '^[A-Z0-9][A-Z0-9._-]{0,39}$';
const CODE_HINT = 'Huruf besar, nombor, titik, sengkang atau garis bawah';

export const ENTITIES: Record<EntityKey, EntityDef> = {
  departments: {
    key: 'departments', table: 'departments', title: 'Jabatan', singular: 'jabatan', group: 'Organisasi',
    permission: 'org', codeField: 'code', labelField: 'name', searchFields: ['code', 'name'], defaultSort: 'sort_order', softDelete: true,
    fields: [
      { name: 'code', label: 'Kod', kind: 'code', required: true, pattern: CODE, patternHint: CODE_HINT, list: true, immutable: true, maxLength: 20 },
      { name: 'name', label: 'Nama jabatan', kind: 'text', required: true, list: true, maxLength: 120 },
      { name: 'parent_id', label: 'Jabatan induk', kind: 'ref', ref: { entity: 'departments', labelColumn: 'name' } },
      { name: 'head_employee_id', label: 'Ketua jabatan', kind: 'ref', ref: { entity: 'employees', labelColumn: 'full_name' }, list: true },
      { name: 'is_production', label: 'Jabatan pengeluaran', kind: 'boolean', list: true, help: 'Boleh dipilih sebagai peringkat dalam routing pengeluaran' },
      { name: 'sort_order', label: 'Susunan', kind: 'integer', min: 0, max: 999, defaultValue: 0, list: true },
      { name: 'status', label: 'Status', kind: 'enum', options: STATUS_ACTIVE, required: true, defaultValue: 'ACTIVE', list: true },
    ],
  },
  positions: {
    key: 'positions', table: 'positions', title: 'Jawatan', singular: 'jawatan', group: 'Organisasi',
    permission: 'org', labelField: 'name', searchFields: ['name'], defaultSort: 'name', softDelete: true,
    fields: [
      { name: 'name', label: 'Nama jawatan', kind: 'text', required: true, list: true, maxLength: 120 },
      { name: 'department_id', label: 'Jabatan', kind: 'ref', ref: { entity: 'departments', labelColumn: 'name' }, list: true },
      { name: 'level', label: 'Tahap (1–9)', kind: 'integer', min: 1, max: 9, required: true, defaultValue: 1, list: true },
    ],
  },
  shifts: {
    key: 'shifts', table: 'shifts', title: 'Syif', singular: 'syif', group: 'Organisasi',
    permission: 'org', labelField: 'name', searchFields: ['name'], defaultSort: 'start_time', softDelete: true,
    fields: [
      { name: 'name', label: 'Nama syif', kind: 'text', required: true, list: true, maxLength: 60 },
      { name: 'start_time', label: 'Mula', kind: 'time', required: true, list: true },
      { name: 'end_time', label: 'Tamat', kind: 'time', required: true, list: true },
      { name: 'break_minutes', label: 'Rehat (minit)', kind: 'integer', min: 0, max: 240, defaultValue: 60, list: true },
    ],
  },
  workstations: {
    key: 'workstations', table: 'workstations', title: 'Stesen kerja', singular: 'stesen kerja', group: 'Organisasi',
    permission: 'org', codeField: 'code', labelField: 'name', searchFields: ['code', 'name'], defaultSort: 'code', softDelete: true,
    fields: [
      { name: 'code', label: 'Kod', kind: 'code', required: true, pattern: CODE, patternHint: CODE_HINT, list: true, immutable: true, maxLength: 20 },
      { name: 'name', label: 'Nama', kind: 'text', required: true, list: true, maxLength: 120 },
      { name: 'department_id', label: 'Jabatan', kind: 'ref', ref: { entity: 'departments', labelColumn: 'name' }, required: true, list: true },
    ],
  },
  employees: {
    key: 'employees', table: 'employees', title: 'Pekerja', singular: 'pekerja', group: 'Organisasi',
    permission: 'employee', codeField: 'employee_no', labelField: 'full_name', searchFields: ['employee_no', 'full_name', 'email'],
    defaultSort: 'employee_no', numberSequence: 'EMPLOYEE', softDelete: true,
    fields: [
      { name: 'employee_no', label: 'No. pekerja', kind: 'code', pattern: CODE, patternHint: 'Kosongkan untuk nombor automatik', list: true, immutable: true, maxLength: 20 },
      { name: 'full_name', label: 'Nama penuh', kind: 'text', required: true, list: true, maxLength: 160 },
      { name: 'department_id', label: 'Jabatan', kind: 'ref', ref: { entity: 'departments', labelColumn: 'name' }, required: true, list: true },
      { name: 'position_id', label: 'Jawatan', kind: 'ref', ref: { entity: 'positions', labelColumn: 'name' }, list: true },
      { name: 'supervisor_id', label: 'Penyelia', kind: 'ref', ref: { entity: 'employees', labelColumn: 'full_name' } },
      { name: 'shift_id', label: 'Syif', kind: 'ref', ref: { entity: 'shifts', labelColumn: 'name' } },
      { name: 'workstation_id', label: 'Stesen kerja', kind: 'ref', ref: { entity: 'workstations', labelColumn: 'name' } },
      { name: 'employment_status', label: 'Status pekerjaan', kind: 'enum', required: true, defaultValue: 'PERMANENT', list: true,
        options: [['PERMANENT', 'Tetap'], ['CONTRACT', 'Kontrak'], ['PROBATION', 'Percubaan'], ['INTERN', 'Pelatih'], ['RESIGNED', 'Berhenti']] },
      { name: 'join_date', label: 'Tarikh masuk', kind: 'date' },
      { name: 'exit_date', label: 'Tarikh keluar', kind: 'date' },
      { name: 'phone', label: 'Telefon', kind: 'phone' },
      { name: 'email', label: 'E-mel', kind: 'email' },
      { name: 'status', label: 'Status', kind: 'enum', options: STATUS_ACTIVE, required: true, defaultValue: 'ACTIVE', list: true },
    ],
  },
  units: {
    key: 'units', table: 'units_of_measure', title: 'Unit ukuran', singular: 'unit ukuran', group: 'Produk',
    permission: 'item', codeField: 'code', labelField: 'code', searchFields: ['code', 'name'], defaultSort: 'code', softDelete: true,
    fields: [
      { name: 'code', label: 'Kod', kind: 'code', required: true, pattern: '^[A-Z0-9_]{1,12}$', patternHint: 'Cth. KG, PCS, CTN', list: true, immutable: true },
      { name: 'name', label: 'Nama', kind: 'text', required: true, list: true, maxLength: 60 },
      { name: 'category', label: 'Kategori', kind: 'enum', required: true, list: true,
        options: [['MASS', 'Berat'], ['VOLUME', 'Isipadu'], ['COUNT', 'Bilangan'], ['LENGTH', 'Panjang']] },
    ],
  },
  'item-categories': {
    key: 'item-categories', table: 'item_categories', title: 'Kategori item', singular: 'kategori', group: 'Produk',
    permission: 'item', labelField: 'name', searchFields: ['name'], defaultSort: 'name', softDelete: true,
    fields: [
      { name: 'name', label: 'Nama', kind: 'text', required: true, list: true, maxLength: 120 },
      { name: 'item_type', label: 'Jenis item', kind: 'enum', required: true, list: true,
        options: [['RAW', 'Bahan mentah'], ['PACKAGING', 'Pembungkusan'], ['WIP', 'WIP'], ['FINISHED', 'Barang siap']] },
      { name: 'parent_id', label: 'Kategori induk', kind: 'ref', ref: { entity: 'item-categories', labelColumn: 'name' } },
    ],
  },
  items: {
    key: 'items', table: 'items', title: 'SKU / Item', singular: 'item', group: 'Produk',
    permission: 'item', codeField: 'item_code', labelField: 'name', searchFields: ['item_code', 'name', 'barcode'], defaultSort: 'item_code', softDelete: true,
    fields: [
      { name: 'item_code', label: 'Kod SKU', kind: 'code', required: true, pattern: '^[A-Z0-9][A-Z0-9._-]{1,39}$', patternHint: CODE_HINT, list: true, immutable: true },
      { name: 'name', label: 'Nama produk', kind: 'text', required: true, list: true, maxLength: 200 },
      { name: 'item_type', label: 'Jenis', kind: 'enum', required: true, list: true,
        options: [['RAW', 'Bahan mentah'], ['PACKAGING', 'Pembungkusan'], ['WIP', 'WIP'], ['FINISHED', 'Barang siap']] },
      { name: 'category_id', label: 'Kategori', kind: 'ref', ref: { entity: 'item-categories', labelColumn: 'name' } },
      { name: 'base_uom_id', label: 'Unit asas', kind: 'ref', ref: { entity: 'units', labelColumn: 'code' }, required: true, list: true },
      { name: 'barcode', label: 'Barcode', kind: 'text', maxLength: 40 },
      { name: 'description', label: 'Keterangan', kind: 'textarea', maxLength: 2000 },
      { name: 'is_lot_tracked', label: 'Jejak lot / batch', kind: 'boolean', defaultValue: true },
      { name: 'is_expiry_tracked', label: 'Jejak tarikh luput', kind: 'boolean', defaultValue: false, help: 'Wajib untuk barang siap' },
      { name: 'shelf_life_days', label: 'Hayat simpanan (hari)', kind: 'integer', min: 1, max: 3650, list: true },
      { name: 'min_sell_shelf_life_days', label: 'Baki hayat minimum untuk dijual (hari)', kind: 'integer', min: 0, max: 3650 },
      { name: 'storage_condition', label: 'Keadaan simpanan', kind: 'text', maxLength: 200 },
      { name: 'min_stock', label: 'Stok minimum', kind: 'number', min: 0, defaultValue: 0 },
      { name: 'max_stock', label: 'Stok maksimum', kind: 'number', min: 0 },
      { name: 'reorder_level', label: 'Paras pesanan semula', kind: 'number', min: 0, defaultValue: 0, list: true },
      { name: 'reorder_qty', label: 'Kuantiti pesanan semula', kind: 'number', min: 0, defaultValue: 0 },
      { name: 'status', label: 'Status', kind: 'enum', required: true, defaultValue: 'ACTIVE', list: true,
        options: [['ACTIVE', 'Aktif'], ['INACTIVE', 'Tidak aktif'], ['DISCONTINUED', 'Dihentikan']] },
    ],
  },
  warehouses: {
    key: 'warehouses', table: 'warehouses', title: 'Gudang', singular: 'gudang', group: 'Gudang',
    permission: 'warehouse', codeField: 'code', labelField: 'name', searchFields: ['code', 'name'], defaultSort: 'code', softDelete: true,
    fields: [
      { name: 'code', label: 'Kod', kind: 'code', required: true, pattern: '^[A-Z0-9_-]{1,20}$', patternHint: CODE_HINT, list: true, immutable: true },
      { name: 'name', label: 'Nama', kind: 'text', required: true, list: true, maxLength: 120 },
      { name: 'type', label: 'Jenis', kind: 'enum', required: true, defaultValue: 'MAIN', list: true,
        options: [['MAIN', 'Utama'], ['FACTORY', 'Kilang'], ['TRANSIT', 'Transit'], ['THIRD_PARTY', 'Pihak ketiga']] },
      { name: 'status', label: 'Status', kind: 'enum', options: STATUS_ACTIVE, required: true, defaultValue: 'ACTIVE', list: true },
    ],
  },
  locations: {
    key: 'locations', table: 'warehouse_locations', title: 'Lokasi gudang', singular: 'lokasi', group: 'Gudang',
    permission: 'warehouse', codeField: 'code', labelField: 'code', searchFields: ['code', 'zone'], defaultSort: 'code', softDelete: true,
    fields: [
      { name: 'warehouse_id', label: 'Gudang', kind: 'ref', ref: { entity: 'warehouses', labelColumn: 'name' }, required: true, list: true },
      { name: 'code', label: 'Kod lokasi', kind: 'code', required: true, pattern: '^[A-Z0-9_-]{1,30}$', patternHint: 'Cth. A-01-03', list: true, immutable: true },
      { name: 'zone', label: 'Zon', kind: 'text', maxLength: 60, list: true },
      { name: 'location_type', label: 'Jenis lokasi', kind: 'enum', required: true, defaultValue: 'STORAGE', list: true,
        options: [['RECEIVING', 'Penerimaan'], ['STORAGE', 'Simpanan'], ['QUARANTINE', 'Kuarantin'], ['PICKING', 'Picking'],
                  ['DISPATCH', 'Penghantaran'], ['PRODUCTION', 'Pengeluaran'], ['DAMAGED', 'Rosak']] },
      { name: 'is_active', label: 'Aktif', kind: 'boolean', defaultValue: true, list: true },
    ],
  },
  suppliers: {
    key: 'suppliers', table: 'suppliers', title: 'Pembekal', singular: 'pembekal', group: 'Pembelian',
    permission: 'supplier', codeField: 'supplier_code', labelField: 'name', searchFields: ['supplier_code', 'name', 'contact_person', 'email'],
    defaultSort: 'supplier_code', numberSequence: 'SUPPLIER', softDelete: true,
    fields: [
      { name: 'supplier_code', label: 'Kod pembekal', kind: 'code', pattern: '^[A-Z0-9_-]{1,20}$', patternHint: 'Kosongkan untuk nombor automatik', list: true, immutable: true },
      { name: 'name', label: 'Nama syarikat', kind: 'text', required: true, list: true, maxLength: 200 },
      { name: 'contact_person', label: 'Pegawai dihubungi', kind: 'text', list: true, maxLength: 120 },
      { name: 'phone', label: 'Telefon', kind: 'phone', list: true },
      { name: 'email', label: 'E-mel', kind: 'email' },
      { name: 'payment_terms_days', label: 'Terma bayaran (hari)', kind: 'integer', min: 0, max: 365, defaultValue: 30, list: true },
      { name: 'lead_time_days', label: 'Masa penghantaran (hari)', kind: 'integer', min: 0, max: 365, defaultValue: 7 },
      { name: 'currency', label: 'Mata wang', kind: 'code', pattern: '^[A-Z]{3}$', defaultValue: 'MYR' },
      { name: 'status', label: 'Status', kind: 'enum', required: true, defaultValue: 'ACTIVE', list: true,
        options: [['ACTIVE', 'Aktif'], ['ON_HOLD', 'Ditahan'], ['BLACKLISTED', 'Disenarai hitam'], ['INACTIVE', 'Tidak aktif']] },
    ],
  },
  regions: {
    key: 'regions', table: 'regions', title: 'Kawasan', singular: 'kawasan', group: 'Jualan',
    permission: 'sales_setup', labelField: 'name', searchFields: ['name', 'state'], defaultSort: 'name', softDelete: true,
    fields: [
      { name: 'name', label: 'Nama kawasan', kind: 'text', required: true, list: true, maxLength: 80 },
      { name: 'state', label: 'Negeri', kind: 'text', list: true, maxLength: 80 },
    ],
  },
  'sales-channels': {
    key: 'sales-channels', table: 'sales_channels', title: 'Saluran jualan', singular: 'saluran', group: 'Jualan',
    permission: 'sales_setup', codeField: 'code', labelField: 'name', searchFields: ['code', 'name'], defaultSort: 'code', softDelete: false,
    fields: [
      { name: 'code', label: 'Kod', kind: 'code', required: true, pattern: '^[A-Z0-9_]{1,30}$', list: true, immutable: true },
      { name: 'name', label: 'Nama', kind: 'text', required: true, list: true, maxLength: 80 },
      { name: 'channel_type', label: 'Jenis', kind: 'enum', required: true, list: true,
        options: [['B2B', 'B2B'], ['B2C', 'B2C'], ['MARKETPLACE', 'Marketplace']] },
      { name: 'min_shelf_life_days', label: 'Baki hayat minimum (hari)', kind: 'integer', min: 0, max: 3650, defaultValue: 0, list: true },
      { name: 'is_active', label: 'Aktif', kind: 'boolean', defaultValue: true, list: true },
    ],
  },
  customers: {
    key: 'customers', table: 'customers', title: 'Pelanggan', singular: 'pelanggan', group: 'Jualan',
    permission: 'customer', codeField: 'customer_no', labelField: 'name', searchFields: ['customer_no', 'name', 'phone', 'email'],
    defaultSort: 'customer_no', numberSequence: 'CUSTOMER', softDelete: true,
    fields: [
      { name: 'customer_no', label: 'No. pelanggan', kind: 'code', pattern: CODE, patternHint: 'Kosongkan untuk nombor automatik', list: true, immutable: true },
      { name: 'name', label: 'Nama', kind: 'text', required: true, list: true, maxLength: 200 },
      { name: 'customer_type', label: 'Jenis', kind: 'enum', required: true, defaultValue: 'INDIVIDUAL', list: true,
        options: [['INDIVIDUAL', 'Individu'], ['BUSINESS', 'Perniagaan']] },
      { name: 'phone', label: 'Telefon', kind: 'phone', list: true },
      { name: 'email', label: 'E-mel', kind: 'email' },
      { name: 'region_id', label: 'Kawasan', kind: 'ref', ref: { entity: 'regions', labelColumn: 'name' }, list: true },
      { name: 'tax_no', label: 'No. cukai (TIN)', kind: 'text', maxLength: 40 },
      { name: 'status', label: 'Status', kind: 'enum', options: PARTNER_STATUS, required: true, defaultValue: 'ACTIVE', list: true },
    ],
  },
  agents: {
    key: 'agents', table: 'agents', title: 'Ejen', singular: 'ejen', group: 'Jualan',
    permission: 'agent', codeField: 'agent_code', labelField: 'name', searchFields: ['agent_code', 'name', 'phone', 'email'],
    defaultSort: 'agent_code', numberSequence: 'AGENT', softDelete: true,
    fields: [
      { name: 'agent_code', label: 'Kod ejen', kind: 'code', pattern: '^[A-Z0-9_-]{1,20}$', patternHint: 'Kosongkan untuk nombor automatik', list: true, immutable: true },
      { name: 'name', label: 'Nama ejen', kind: 'text', required: true, list: true, maxLength: 160 },
      { name: 'phone', label: 'Telefon', kind: 'phone', list: true },
      { name: 'email', label: 'E-mel', kind: 'email' },
      { name: 'region_id', label: 'Kawasan', kind: 'ref', ref: { entity: 'regions', labelColumn: 'name' }, list: true },
      { name: 'sales_pic_employee_id', label: 'PIC jualan', kind: 'ref', ref: { entity: 'employees', labelColumn: 'full_name' }, list: true },
      { name: 'agent_type', label: 'Jenis ejen', kind: 'text', maxLength: 60 },
      { name: 'pricing_tier', label: 'Tier harga', kind: 'code', pattern: '^[A-Z0-9_]{1,20}$' },
      { name: 'credit_limit', label: 'Had kredit (RM)', kind: 'money', min: 0, defaultValue: 0, approveOnly: true, list: true },
      { name: 'payment_terms_days', label: 'Terma bayaran (hari)', kind: 'integer', min: 0, max: 365, defaultValue: 0, approveOnly: true },
      { name: 'registration_date', label: 'Tarikh daftar', kind: 'date' },
      { name: 'status', label: 'Status', kind: 'enum', options: PARTNER_STATUS, required: true, defaultValue: 'PENDING', list: true },
    ],
  },
  distributors: {
    key: 'distributors', table: 'distributors', title: 'Distributor', singular: 'distributor', group: 'Jualan',
    permission: 'distributor', codeField: 'distributor_code', labelField: 'company_name', searchFields: ['distributor_code', 'company_name', 'contact_person'],
    defaultSort: 'distributor_code', numberSequence: 'DISTRIBUTOR', softDelete: true,
    fields: [
      { name: 'distributor_code', label: 'Kod distributor', kind: 'code', pattern: '^[A-Z0-9_-]{1,20}$', patternHint: 'Kosongkan untuk nombor automatik', list: true, immutable: true },
      { name: 'company_name', label: 'Nama syarikat', kind: 'text', required: true, list: true, maxLength: 200 },
      { name: 'contact_person', label: 'Pegawai dihubungi', kind: 'text', maxLength: 120, list: true },
      { name: 'phone', label: 'Telefon', kind: 'phone' },
      { name: 'email', label: 'E-mel', kind: 'email' },
      { name: 'region_id', label: 'Kawasan', kind: 'ref', ref: { entity: 'regions', labelColumn: 'name' }, list: true },
      { name: 'territory', label: 'Wilayah', kind: 'text', maxLength: 200 },
      { name: 'sales_pic_employee_id', label: 'PIC jualan', kind: 'ref', ref: { entity: 'employees', labelColumn: 'full_name' }, list: true },
      { name: 'credit_limit', label: 'Had kredit (RM)', kind: 'money', min: 0, defaultValue: 0, approveOnly: true, list: true },
      { name: 'payment_terms_days', label: 'Terma bayaran (hari)', kind: 'integer', min: 0, max: 365, defaultValue: 30, approveOnly: true },
      { name: 'status', label: 'Status', kind: 'enum', options: PARTNER_STATUS, required: true, defaultValue: 'ACTIVE', list: true },
    ],
  },
};

export function getEntity(key: string): EntityDef | null {
  return Object.prototype.hasOwnProperty.call(ENTITIES, key) ? ENTITIES[key as EntityKey] : null;
}

export const ENTITY_LIST: EntityDef[] = Object.values(ENTITIES);

/** Lajur yang dipilih untuk paparan senarai (termasuk id & deleted_at) */
export function listColumns(def: EntityDef): string[] {
  const cols = ['id', ...def.fields.filter((f) => f.list).map((f) => f.name)];
  if (def.softDelete) cols.push('deleted_at');
  return [...new Set(cols)];
}
