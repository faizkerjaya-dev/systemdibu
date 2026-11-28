/**
 * Import pukal data induk daripada CSV: padan pengepala → medan, sahkan setiap
 * baris dengan peraturan yang sama seperti borang, dan hasilkan laporan ralat
 * baris demi baris. Rujukan (FK) diberi dalam bentuk kod/nama dan ditukar
 * kepada id melalui peta carian yang disediakan oleh pelayan.
 */
import type { EntityDef, FieldDef } from './entities.ts';
import { normalizeHeader, type CsvTable } from './csv.ts';
import { validateRecord, type CleanRecord } from './validate.ts';

export interface ImportRowResult {
  rowNumber: number;          // nombor baris dalam fail (pengepala = 1)
  data: CleanRecord | null;
  errors: string[];
}

export interface ImportReport {
  unknownHeaders: string[];
  missingRequired: string[];
  rows: ImportRowResult[];
  validCount: number;
  errorCount: number;
}

/** Peta: nama entiti rujukan → (kod/nama huruf kecil → id) */
export type RefLookup = Partial<Record<string, Map<string, string>>>;

export const MAX_IMPORT_ROWS = 2000;

/** Pengepala diterima sebagai nama medan ("item_code") atau label ("Kod SKU") */
export function mapHeaders(def: EntityDef, headers: string[]): { map: Map<string, FieldDef>; unknown: string[] } {
  const byKey = new Map<string, FieldDef>();
  for (const f of def.fields) {
    byKey.set(normalizeHeader(f.name), f);
    byKey.set(normalizeHeader(f.label), f);
  }
  const map = new Map<string, FieldDef>();
  const unknown: string[] = [];
  for (const h of headers) {
    const f = byKey.get(h);
    if (f) map.set(h, f); else if (h) unknown.push(h);
  }
  return { map, unknown };
}

export function buildImport(def: EntityDef, table: CsvTable, refs: RefLookup): ImportReport {
  const { map, unknown } = mapHeaders(def, table.headers);
  const mapped = new Set([...map.values()].map((f) => f.name));
  const missingRequired = def.fields
    .filter((f) => f.required && f.defaultValue === undefined && !mapped.has(f.name))
    .filter((f) => !(def.numberSequence && f.name === def.codeField))
    .map((f) => f.label);

  const rows: ImportRowResult[] = [];
  if (table.rows.length > MAX_IMPORT_ROWS) {
    return {
      unknownHeaders: unknown, missingRequired,
      rows: [{ rowNumber: 0, data: null, errors: [`Maksimum ${MAX_IMPORT_ROWS} baris setiap import (fail ini ${table.rows.length})`] }],
      validCount: 0, errorCount: 1,
    };
  }

  const seenCodes = new Map<string, number>();
  table.rows.forEach((raw, i) => {
    const rowNumber = i + 2;
    const input: Record<string, string> = {};
    const errors: string[] = [];
    for (const [h, f] of map) {
      let v = raw[h] ?? '';
      if (f.kind === 'ref' && v !== '') {
        const id = refs[f.ref!.entity]?.get(v.trim().toLowerCase());
        if (!id) { errors.push(`${f.label}: "${v}" tidak dijumpai`); continue; }
        v = id;
      }
      input[f.name] = v;
    }
    const res = validateRecord(def, input, { mode: 'create', canApprove: true });
    errors.push(...Object.values(res.errors));
    if (def.codeField && typeof res.data[def.codeField] === 'string') {
      const code = res.data[def.codeField] as string;
      const prev = seenCodes.get(code);
      if (prev) errors.push(`Kod ${code} berulang dalam fail (baris ${prev})`);
      else seenCodes.set(code, rowNumber);
    }
    rows.push({ rowNumber, data: errors.length ? null : res.data, errors });
  });

  const errorCount = rows.filter((r) => r.errors.length).length;
  return { unknownHeaders: unknown, missingRequired, rows, validCount: rows.length - errorCount, errorCount };
}

/** Templat CSV kosong untuk dimuat turun (pengepala = nama medan + satu baris contoh berlabel DEMO) */
export function templateHeaders(def: EntityDef): string[] {
  return def.fields.filter((f) => !f.approveOnly || true).map((f) => f.name);
}
