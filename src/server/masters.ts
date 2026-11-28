import 'server-only';
import { supabaseServer } from '@/lib/supabase/server';
import { requirePermission, ForbiddenError } from '@/server/session';
import { ENTITIES, listColumns, type EntityDef, type EntityKey } from '@/lib/pure/entities.ts';
import { validateRecord, validateMerged, type RawInput, type CleanRecord } from '@/lib/pure/validate.ts';
import { rangeOf, searchFilter, type ListQuery } from '@/lib/pure/list-query.ts';
import { mapDbError, type DomainError } from '@/lib/pure/errors.ts';
import { parseCsv } from '@/lib/pure/csv.ts';
import { buildImport, type ImportReport, type RefLookup } from '@/lib/pure/import.ts';

/**
 * Servis data induk generik. Semua operasi:
 *  1. menyemak kebenaran (requirePermission) — mesej awal yang jelas;
 *  2. mengesahkan input dengan peraturan dikongsi (validate.ts);
 *  3. menulis melalui klien sesi pengguna supaya RLS + trigger audit berkuat kuasa.
 */

export type Result<T = { id: string }> =
  | ({ ok: true } & T)
  | { ok: false; error: DomainError; fieldErrors?: Record<string, string> };

const fail = (error: DomainError, fieldErrors?: Record<string, string>): Result<never> => ({ ok: false, error, fieldErrors });

function forbidden(): DomainError {
  return { code: 'FORBIDDEN', status: 403, message: 'Anda tiada kebenaran untuk tindakan ini' };
}

async function guard(code: string): Promise<DomainError | null> {
  try {
    await requirePermission(code);
    return null;
  } catch (e) {
    if (e instanceof ForbiddenError) return forbidden();
    throw e;
  }
}

/** Pilihan lajur untuk PostgREST, termasuk label bagi rujukan: department_id__ref:department_id(name) */
function selectFor(def: EntityDef, columns: string[]): string {
  const refs = def.fields
    .filter((f) => f.kind === 'ref' && columns.includes(f.name))
    .map((f) => `${f.name}__ref:${f.name}(${f.ref!.labelColumn})`);
  return [...columns, ...refs].join(',');
}

export interface ListResult {
  rows: Record<string, unknown>[];
  total: number;
}

export async function listRecords(def: EntityDef, q: ListQuery): Promise<ListResult> {
  const sb = await supabaseServer();
  const [from, to] = rangeOf(q);
  let query = sb.from(def.table).select(selectFor(def, listColumns(def)), { count: 'exact' });
  const search = searchFilter(def, q.q);
  if (search) query = query.or(search);
  for (const [k, v] of Object.entries(q.filters)) query = query.eq(k, v === 'true' ? true : v === 'false' ? false : v);
  if (def.softDelete && !q.showDeleted) query = query.is('deleted_at', null);
  const { data, count, error } = await query.order(q.sort.column, { ascending: q.sort.ascending }).range(from, to);
  if (error) throw Object.assign(new Error(error.message), { domain: mapDbError(error) });
  return { rows: (data ?? []) as unknown as Record<string, unknown>[], total: count ?? 0 };
}

export async function getRecord(def: EntityDef, id: string): Promise<Record<string, unknown> | null> {
  const sb = await supabaseServer();
  const cols = ['*', ...def.fields.filter((f) => f.kind === 'ref').map((f) => `${f.name}__ref:${f.name}(${f.ref!.labelColumn})`)];
  const { data } = await sb.from(def.table).select(cols.join(',')).eq('id', id).maybeSingle();
  return (data as Record<string, unknown> | null) ?? null;
}

export interface RefOption { id: string; label: string }

/** Pilihan untuk medan rujukan (dropdown). RLS menapis mengikut skop pengguna. */
export async function refOptions(def: EntityDef): Promise<Record<string, RefOption[]>> {
  const sb = await supabaseServer();
  const out: Record<string, RefOption[]> = {};
  await Promise.all(def.fields.filter((f) => f.kind === 'ref').map(async (f) => {
    const target = ENTITIES[f.ref!.entity];
    let query = sb.from(target.table).select(`id, ${f.ref!.labelColumn}`).order(f.ref!.labelColumn).limit(1000);
    if (target.softDelete) query = query.is('deleted_at', null);
    const { data } = await query;
    out[f.name] = ((data ?? []) as unknown as Record<string, string>[]).map((r) => ({ id: r.id, label: r[f.ref!.labelColumn] }));
  }));
  return out;
}

async function assignCode(def: EntityDef, data: CleanRecord): Promise<DomainError | null> {
  if (!def.numberSequence || !def.codeField || data[def.codeField]) return null;
  const sb = await supabaseServer();
  const { data: code, error } = await sb.rpc('next_document_number', { p_doc_type: def.numberSequence });
  if (error) return mapDbError(error);
  data[def.codeField] = code as string;
  return null;
}

export async function createRecord(key: EntityKey, input: RawInput): Promise<Result> {
  const def = ENTITIES[key];
  const denied = await guard(`${def.permission}.create`);
  if (denied) return fail(denied);
  const session = await requirePermission(`${def.permission}.create`);
  const v = validateRecord(def, input, { mode: 'create', canApprove: session.perms.has(`${def.permission}.approve`) });
  if (!v.ok) return fail({ code: 'VALIDATION', status: 400, message: 'Sila semak medan yang ditanda' }, v.errors);
  const codeErr = await assignCode(def, v.data);
  if (codeErr) return fail(codeErr);

  const sb = await supabaseServer();
  const { data, error } = await sb.from(def.table).insert(v.data).select('id').single();
  if (error) {
    const d = mapDbError(error);
    return fail(d, d.field ? { [d.field]: d.message } : undefined);
  }
  return { ok: true, id: (data as { id: string }).id };
}

export async function updateRecord(key: EntityKey, id: string, input: RawInput, reason?: string): Promise<Result> {
  const def = ENTITIES[key];
  const denied = await guard(`${def.permission}.edit`);
  if (denied) return fail(denied);
  const session = await requirePermission(`${def.permission}.edit`);
  const v = validateRecord(def, input, { mode: 'update', canApprove: session.perms.has(`${def.permission}.approve`) });
  if (!v.ok) return fail({ code: 'VALIDATION', status: 400, message: 'Sila semak medan yang ditanda' }, v.errors);

  const existing = await getRecord(def, id);
  if (!existing) return fail({ code: 'NOT_FOUND', status: 404, message: 'Rekod tidak dijumpai' });
  const merged = validateMerged(def, existing as CleanRecord, v.data);
  if (Object.keys(merged).length) return fail({ code: 'VALIDATION', status: 400, message: 'Sila semak medan yang ditanda' }, merged);

  const sb = await supabaseServer({ auditReason: reason });
  const { data, error } = await sb.from(def.table).update(v.data).eq('id', id).select('id');
  if (error) {
    const d = mapDbError(error);
    return fail(d, d.field ? { [d.field]: d.message } : undefined);
  }
  // RLS menapis secara senyap: 0 baris = tiada kebenaran ke atas rekod ini
  if (!data || data.length === 0) return fail(forbidden());
  return { ok: true, id };
}

export async function setDeleted(key: EntityKey, id: string, deleted: boolean, reason: string): Promise<Result> {
  const def = ENTITIES[key];
  if (!def.softDelete) return fail({ code: 'VALIDATION', status: 400, message: 'Rekod jenis ini tidak boleh dipadam' });
  const denied = await guard(`${def.permission}.delete`);
  if (denied) return fail(denied);
  if (!reason.trim()) return fail({ code: 'VALIDATION', status: 400, message: 'Sebab wajib diisi' }, { reason: 'Sebab wajib diisi' });
  const sb = await supabaseServer({ auditReason: reason });
  const { data, error } = await sb.from(def.table)
    .update({ deleted_at: deleted ? new Date().toISOString() : null })
    .eq('id', id).select('id');
  if (error) return fail(mapDbError(error));
  if (!data || data.length === 0) return fail(forbidden());
  return { ok: true, id };
}

export interface AuditEntry {
  id: number;
  occurred_at: string;
  action: string;
  user_id: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  reason: string | null;
}

/** Sejarah aktiviti rekod (kosong jika pengguna tiada audit.view — RLS). */
export async function recordHistory(def: EntityDef, id: string): Promise<AuditEntry[]> {
  const sb = await supabaseServer();
  const { data } = await sb.from('audit_logs')
    .select('id, occurred_at, action, user_id, before, after, reason')
    .eq('entity_type', def.table).eq('entity_id', id)
    .order('occurred_at', { ascending: false }).limit(50);
  return (data ?? []) as AuditEntry[];
}

// ---------------------------------------------------------------- import pukal
async function refLookups(def: EntityDef): Promise<RefLookup> {
  const sb = await supabaseServer();
  const out: RefLookup = {};
  for (const f of def.fields.filter((x) => x.kind === 'ref')) {
    const target = ENTITIES[f.ref!.entity];
    if (out[target.key]) continue;
    const cols = ['id', target.labelField, ...(target.codeField ? [target.codeField] : [])];
    const { data } = await sb.from(target.table).select([...new Set(cols)].join(',')).limit(10000);
    const map = new Map<string, string>();
    for (const r of (data ?? []) as unknown as Record<string, string>[]) {
      if (target.codeField && r[target.codeField]) map.set(String(r[target.codeField]).toLowerCase(), r.id);
      if (r[target.labelField]) map.set(String(r[target.labelField]).toLowerCase(), r.id);
    }
    out[target.key] = map;
  }
  return out;
}

export interface ImportOutcome {
  report: ImportReport;
  inserted: number;
  failed: Array<{ rowNumber: number; message: string }>;
}

/**
 * Import CSV. dryRun = semak sahaja (tiada tulisan). Baris disisip satu demi satu
 * supaya satu baris gagal tidak membatalkan yang lain; setiap sisipan diaudit.
 */
export async function importCsv(key: EntityKey, csvText: string, dryRun: boolean): Promise<Result<{ outcome: ImportOutcome }>> {
  const def = ENTITIES[key];
  const denied = await guard(`${def.permission}.import`);
  if (denied) return fail(denied);
  let table;
  try {
    table = parseCsv(csvText);
  } catch (e) {
    return fail({ code: 'VALIDATION', status: 400, message: (e as Error).message });
  }
  const report = buildImport(def, table, await refLookups(def));
  const outcome: ImportOutcome = { report, inserted: 0, failed: [] };
  if (dryRun || report.missingRequired.length) return { ok: true, outcome };

  const sb = await supabaseServer({ auditReason: `Import CSV ${def.title}` });
  for (const row of report.rows) {
    if (!row.data) continue;
    const data = { ...row.data };
    const codeErr = await assignCode(def, data);
    if (codeErr) { outcome.failed.push({ rowNumber: row.rowNumber, message: codeErr.message }); continue; }
    const { error } = await sb.from(def.table).insert(data);
    if (error) outcome.failed.push({ rowNumber: row.rowNumber, message: mapDbError(error).message });
    else outcome.inserted++;
  }
  return { ok: true, outcome };
}
