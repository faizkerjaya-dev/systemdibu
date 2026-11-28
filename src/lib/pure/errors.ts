/**
 * Menterjemah ralat PostgreSQL / PostgREST kepada mesej mesra pengguna (BM)
 * dengan kod domain yang stabil untuk API: { error: { code, message, field? } }.
 */
export interface DomainError {
  code: string;
  message: string;
  field?: string;
  status: number;
}

interface PgLikeError {
  code?: string;      // SQLSTATE, cth. 23505
  message?: string;
  details?: string;
  hint?: string;
}

const UNIQUE_FIELD: Array<[RegExp, string, string]> = [
  [/item_code/, 'item_code', 'Kod SKU sudah digunakan'],
  [/barcode/, 'barcode', 'Barcode sudah digunakan'],
  [/employee_no/, 'employee_no', 'No. pekerja sudah digunakan'],
  [/supplier_code/, 'supplier_code', 'Kod pembekal sudah digunakan'],
  [/agent_code/, 'agent_code', 'Kod ejen sudah digunakan'],
  [/distributor_code/, 'distributor_code', 'Kod distributor sudah digunakan'],
  [/customer_no/, 'customer_no', 'No. pelanggan sudah digunakan'],
  [/users_company_email/, 'email', 'E-mel sudah didaftarkan'],
  [/one_preferred/, 'is_preferred', 'Bahan ini sudah mempunyai pembekal pilihan'],
  [/_code_key|_code_uq/, 'code', 'Kod sudah digunakan'],
  [/_name_key/, 'name', 'Nama sudah digunakan'],
];

const CHECK_MESSAGES: Array<[RegExp, string, string]> = [
  [/items_finished_tracked/, 'is_expiry_tracked', 'Barang siap mesti dijejak lot dan tarikh luput'],
  [/items_expiry_needs_shelf_life/, 'shelf_life_days', 'Hayat simpanan wajib apabila tarikh luput dijejak'],
  [/items_minmax/, 'max_stock', 'Stok maksimum mesti ≥ stok minimum'],
  [/email_check/, 'email', 'E-mel tidak sah'],
  [/credit_limit_check/, 'credit_limit', 'Had kredit tidak boleh negatif'],
  [/_code_check/, 'code', 'Format kod tidak sah'],
];

const DOMAIN_PREFIX: Array<[string, number, string]> = [
  ['FORBIDDEN', 403, 'Anda tiada kebenaran untuk tindakan ini'],
  ['SELF_ASSIGNMENT', 403, 'Anda tidak boleh menukar peranan atau status akaun sendiri'],
  ['CANNOT_APPROVE_OWN_DOCUMENT', 403, 'Anda tidak boleh meluluskan dokumen yang anda cipta'],
  ['COMPANY_IMMUTABLE', 400, 'Syarikat rekod tidak boleh ditukar'],
  ['NOT_FOUND', 404, 'Rekod tidak dijumpai'],
  ['INVALID_ROLE', 400, 'Peranan ini tidak sesuai untuk jenis pengguna tersebut'],
  ['INVALID_SCOPE', 400, 'Skop (jabatan/gudang) tidak sah'],
  ['NO_SEQUENCE', 400, 'Corak penomboran belum ditetapkan dalam Settings'],
  ['SYSTEM_ROLE', 400, 'Peranan sistem tidak boleh dipadam atau ditukar kodnya'],
  ['IMMUTABLE_TABLE', 400, 'Rekod ini tidak boleh diubah'],
  ['VALIDATION', 400, 'Data tidak sah'],
];

export function mapDbError(err: PgLikeError | null | undefined): DomainError {
  const msg = err?.message ?? '';
  const code = err?.code ?? '';

  for (const [prefix, status, text] of DOMAIN_PREFIX) {
    if (msg.startsWith(prefix)) {
      // Kebenaran: jangan dedahkan nama kebenaran dalaman kepada pengguna akhir
      return { code: prefix, status, message: text };
    }
  }
  if (code === '23505') {
    const hit = UNIQUE_FIELD.find(([re]) => re.test(msg) || re.test(err?.details ?? ''));
    return { code: 'DUPLICATE', status: 409, message: hit ? hit[2] : 'Rekod pendua', field: hit?.[1] };
  }
  if (code === '23514') {
    const hit = CHECK_MESSAGES.find(([re]) => re.test(msg));
    return { code: 'VALIDATION', status: 400, message: hit ? hit[2] : 'Data melanggar peraturan', field: hit?.[1] };
  }
  if (code === '23503') return { code: 'REFERENCE', status: 400, message: 'Rujukan tidak wujud atau masih digunakan' };
  if (code === '23502') return { code: 'VALIDATION', status: 400, message: 'Medan wajib tidak diisi' };
  if (code === '42501' || /row-level security|permission denied/i.test(msg)) {
    return { code: 'FORBIDDEN', status: 403, message: 'Anda tiada kebenaran untuk tindakan ini' };
  }
  if (code === 'PGRST116') return { code: 'NOT_FOUND', status: 404, message: 'Rekod tidak dijumpai' };
  return { code: 'INTERNAL', status: 500, message: 'Ralat tidak dijangka. Sila cuba lagi atau hubungi pentadbir.' };
}
