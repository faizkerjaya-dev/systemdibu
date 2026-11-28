/**
 * Penghurai CSV (RFC 4180) untuk import pukal data induk.
 * Menyokong petikan berganda, koma/baris baharu dalam petikan, BOM UTF-8,
 * pemisah ; (eksport Excel tempatan) dan CRLF.
 */
export interface CsvTable {
  headers: string[];
  rows: Record<string, string>[];
}

export function detectDelimiter(firstLine: string): ',' | ';' | '\t' {
  const counts = { ',': 0, ';': 0, '\t': 0 } as Record<string, number>;
  let inQuotes = false;
  for (const ch of firstLine) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && ch in counts) counts[ch]++;
  }
  if (counts['\t'] > counts[','] && counts['\t'] > counts[';']) return '\t';
  return counts[';'] > counts[','] ? ';' : ',';
}

export function parseCsvRows(text: string, delimiter?: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const d = delimiter ?? detectDelimiter(firstLine);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else { inQuotes = false; }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && field === '') { inQuotes = true; continue; }
    if (ch === d) { row.push(field); field = ''; continue; }
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      rows.push(row); row = [];
      continue;
    }
    field += ch;
  }
  if (inQuotes) throw new Error('CSV tidak sah: petikan tidak ditutup');
  if (field !== '' || row.length > 0) { row.push(field); rows.push(row); }
  // buang baris kosong sepenuhnya
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Pengepala dinormalkan: huruf kecil, ruang → _, contoh "Kod SKU" kekal sebagai label untuk dipadankan kemudian */
export function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/\s+/g, '_');
}

export function parseCsv(text: string, delimiter?: string): CsvTable {
  const rows = parseCsvRows(text, delimiter);
  if (rows.length === 0) return { headers: [], rows: [] };
  const headers = rows[0].map(normalizeHeader);
  const dup = headers.find((h, i) => h && headers.indexOf(h) !== i);
  if (dup) throw new Error(`CSV tidak sah: pengepala berganda "${dup}"`);
  return {
    headers,
    rows: rows.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? '').trim()]))),
  };
}

/** Jana CSV (untuk templat import & eksport) dengan petikan bila perlu */
export function toCsv(headers: string[], rows: ReadonlyArray<Record<string, unknown>>): string {
  const esc = (v: unknown): string => {
    const s = v === null || v === undefined ? '' : String(v);
    // Elak suntikan formula Excel (=, +, -, @ di awal sel)
    const safe = /^[=+\-@]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
    return /[",\r\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return [headers.map(esc).join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\r\n') + '\r\n';
}
