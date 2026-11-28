/**
 * Validasi & penukaran input data induk berdasarkan FieldDef.
 * Dikongsi oleh borang (klien), Server Actions, API dan import pukal, supaya
 * peraturan yang sama dikuatkuasakan di semua pintu masuk. Pangkalan data
 * mengulangi peraturan penting sebagai CHECK/UNIQUE (benteng terakhir).
 */
import type { EntityDef, FieldDef } from './entities.ts';

export type RawInput = Record<string, string | number | boolean | null | undefined>;
export type CleanValue = string | number | boolean | null;
export type CleanRecord = Record<string, CleanValue>;

export interface ValidationResult {
  ok: boolean;
  data: CleanRecord;
  errors: Record<string, string>;
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE = /^[0-9+()\-\s]{6,20}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isBlank(v: unknown): boolean {
  return v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
}

function validDate(s: string): boolean {
  if (!DATE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Tukar & sahkan satu medan. Memulangkan [nilai, ralat]. */
export function coerceField(f: FieldDef, raw: unknown): [CleanValue, string | null] {
  if (f.kind === 'boolean') {
    if (raw === true || raw === 'true' || raw === 'on' || raw === '1' || raw === 1 || raw === 'ya' || raw === 'Ya') return [true, null];
    if (isBlank(raw) || raw === false || raw === 'false' || raw === '0' || raw === 0 || raw === 'tidak' || raw === 'Tidak') return [false, null];
    return [null, `${f.label}: nilai ya/tidak tidak sah`];
  }
  if (isBlank(raw)) {
    return f.required ? [null, `${f.label} wajib diisi`] : [null, null];
  }
  const s = String(raw).trim();

  switch (f.kind) {
    case 'text':
    case 'textarea': {
      if (f.maxLength && s.length > f.maxLength) return [null, `${f.label}: maksimum ${f.maxLength} aksara`];
      return [s, null];
    }
    case 'code': {
      const up = s.toUpperCase();
      if (f.maxLength && up.length > f.maxLength) return [null, `${f.label}: maksimum ${f.maxLength} aksara`];
      if (f.pattern && !new RegExp(f.pattern).test(up)) return [null, `${f.label} tidak sah${f.patternHint ? ` (${f.patternHint})` : ''}`];
      return [up, null];
    }
    case 'email': {
      const low = s.toLowerCase();
      return EMAIL.test(low) ? [low, null] : [null, `${f.label} tidak sah`];
    }
    case 'phone':
      return PHONE.test(s) ? [s, null] : [null, `${f.label} tidak sah`];
    case 'date':
      return validDate(s) ? [s, null] : [null, `${f.label}: format tarikh YYYY-MM-DD`];
    case 'time':
      return TIME.test(s) ? [s.length === 5 ? s : s.slice(0, 5), null] : [null, `${f.label}: format masa HH:MM`];
    case 'enum': {
      const up = s.toUpperCase();
      const hit = (f.options ?? []).find(([v, label]) => v === up || label.toLowerCase() === s.toLowerCase());
      return hit ? [hit[0], null] : [null, `${f.label}: pilihan tidak sah`];
    }
    case 'ref':
      return UUID.test(s) ? [s.toLowerCase(), null] : [null, `${f.label}: rujukan tidak sah`];
    case 'number':
    case 'integer':
    case 'money': {
      const n = Number(s.replace(/,/g, ''));
      if (!Number.isFinite(n)) return [null, `${f.label} mesti nombor`];
      if (f.kind === 'integer' && !Number.isInteger(n)) return [null, `${f.label} mesti nombor bulat`];
      if (f.min !== undefined && n < f.min) return [null, `${f.label} mesti ≥ ${f.min}`];
      if (f.max !== undefined && n > f.max) return [null, `${f.label} mesti ≤ ${f.max}`];
      const v = f.kind === 'money' ? Math.round(n * 100) / 100 : n;
      return [v, null];
    }
  }
}

/** Peraturan merentas medan (selari dengan CHECK dalam pangkalan data). */
function crossFieldRules(def: EntityDef, d: CleanRecord, errors: Record<string, string>): void {
  if (def.key === 'items') {
    if (d.item_type === 'FINISHED' && (d.is_lot_tracked !== true || d.is_expiry_tracked !== true)) {
      errors.is_expiry_tracked = 'Barang siap mesti dijejak lot dan tarikh luput';
    }
    if (d.is_expiry_tracked === true && (d.shelf_life_days === null || d.shelf_life_days === undefined)) {
      errors.shelf_life_days = 'Hayat simpanan wajib apabila tarikh luput dijejak';
    }
    if (typeof d.max_stock === 'number' && typeof d.min_stock === 'number' && d.max_stock < d.min_stock) {
      errors.max_stock = 'Stok maksimum mesti ≥ stok minimum';
    }
  }
  if (def.key === 'employees' && typeof d.join_date === 'string' && typeof d.exit_date === 'string' && d.exit_date < d.join_date) {
    errors.exit_date = 'Tarikh keluar mesti selepas tarikh masuk';
  }
}

export interface ValidateOptions {
  mode: 'create' | 'update';
  /** Pengguna memegang <permission>.approve (boleh ubah medan approveOnly) */
  canApprove?: boolean;
}

/**
 * Sahkan rekod. Mod 'create': medan tidak dihantar mengambil defaultValue.
 * Mod 'update': hanya medan yang dihantar diproses; medan immutable diabaikan.
 */
export function validateRecord(def: EntityDef, input: RawInput, opts: ValidateOptions): ValidationResult {
  const data: CleanRecord = {};
  const errors: Record<string, string> = {};

  for (const f of def.fields) {
    const present = Object.prototype.hasOwnProperty.call(input, f.name);
    if (opts.mode === 'update') {
      if (!present) continue;
      if (f.immutable) continue;
    }
    if (f.approveOnly && !opts.canApprove) {
      if (opts.mode === 'update') continue;          // abaikan secara senyap; DB juga menghalang
      if (present && !isBlank(input[f.name]) && String(input[f.name]) !== String(f.defaultValue ?? '')) {
        errors[f.name] = `${f.label} hanya boleh ditetapkan oleh pelulus`;
        continue;
      }
    }
    let raw = present ? input[f.name] : undefined;
    if (opts.mode === 'create' && isBlank(raw) && f.defaultValue !== undefined && f.kind !== 'boolean') raw = f.defaultValue;
    if (opts.mode === 'create' && !present && f.kind === 'boolean' && f.defaultValue !== undefined) raw = f.defaultValue;
    // Kod dengan nombor automatik boleh dibiarkan kosong semasa cipta
    const autoCode = opts.mode === 'create' && def.numberSequence && f.name === def.codeField;
    const [v, err] = coerceField(autoCode && isBlank(raw) ? { ...f, required: false } : f, raw);
    if (err) errors[f.name] = err;
    else if (!(opts.mode === 'create' && v === null && autoCode)) data[f.name] = v;
  }

  if (opts.mode === 'create') crossFieldRules(def, data, errors);
  return { ok: Object.keys(errors).length === 0, data, errors };
}

/** Untuk kemas kini: gabung rekod sedia ada + perubahan, kemudian semak peraturan merentas medan. */
export function validateMerged(def: EntityDef, existing: CleanRecord, changes: CleanRecord): Record<string, string> {
  const errors: Record<string, string> = {};
  crossFieldRules(def, { ...existing, ...changes }, errors);
  return errors;
}
