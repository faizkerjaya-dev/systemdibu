/**
 * Menghurai parameter URL senarai (carian, penapis, susunan, halaman) kepada
 * bentuk yang selamat. Lajur susunan/penapis hanya diterima jika wujud dalam
 * definisi entiti (senarai putih) — tiada input pengguna terus ke pertanyaan.
 */
import type { EntityDef } from './entities.ts';

export interface ListQuery {
  q: string;
  page: number;
  pageSize: number;
  sort: { column: string; ascending: boolean };
  filters: Record<string, string>;
  showDeleted: boolean;
}

export const PAGE_SIZES = [25, 50, 100] as const;

export function parseListQuery(def: EntityDef, params: Record<string, string | string[] | undefined>): ListQuery {
  const one = (k: string): string => {
    const v = params[k];
    return (Array.isArray(v) ? v[0] : v) ?? '';
  };
  const fieldNames = new Set(def.fields.map((f) => f.name));

  const page = Math.max(1, Math.min(10_000, Number.parseInt(one('page'), 10) || 1));
  const sizeRaw = Number.parseInt(one('size'), 10);
  const pageSize = (PAGE_SIZES as readonly number[]).includes(sizeRaw) ? sizeRaw : 25;

  let sortCol = def.defaultSort;
  let ascending = true;
  const sortRaw = one('sort');
  if (sortRaw) {
    const desc = sortRaw.startsWith('-');
    const col = desc ? sortRaw.slice(1) : sortRaw;
    if (fieldNames.has(col) || col === 'created_at' || col === 'updated_at') {
      sortCol = col;
      ascending = !desc;
    }
  }

  // Penapis: hanya medan enum/boolean/ref dengan nilai yang sah
  const filters: Record<string, string> = {};
  for (const f of def.fields) {
    const v = one(`f.${f.name}`);
    if (!v) continue;
    if (f.kind === 'enum' && (f.options ?? []).some(([o]) => o === v)) filters[f.name] = v;
    if (f.kind === 'boolean' && (v === 'true' || v === 'false')) filters[f.name] = v;
    if (f.kind === 'ref' && /^[0-9a-f-]{36}$/i.test(v)) filters[f.name] = v.toLowerCase();
  }

  // Carian: buang aksara yang bermakna dalam sintaks penapis PostgREST
  const q = one('q').replace(/[,()*%\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

  return { q, page, pageSize, sort: { column: sortCol, ascending }, filters, showDeleted: one('deleted') === '1' };
}

/** Julat baris untuk .range(from, to) Supabase */
export function rangeOf(q: ListQuery): [number, number] {
  const from = (q.page - 1) * q.pageSize;
  return [from, from + q.pageSize - 1];
}

/** Penapis carian OR bagi PostgREST: "code.ilike.%x%,name.ilike.%x%" */
export function searchFilter(def: EntityDef, q: string): string | null {
  if (!q) return null;
  return def.searchFields.map((c) => `${c}.ilike.%${q}%`).join(',');
}

/** Bina semula query string (untuk pautan paginasi/susunan) */
export function toSearchParams(q: ListQuery, override: Partial<{ page: number; sort: string }> = {}): string {
  const p = new URLSearchParams();
  if (q.q) p.set('q', q.q);
  const page = override.page ?? q.page;
  if (page > 1) p.set('page', String(page));
  if (q.pageSize !== 25) p.set('size', String(q.pageSize));
  const sort = override.sort ?? `${q.sort.ascending ? '' : '-'}${q.sort.column}`;
  p.set('sort', sort);
  for (const [k, v] of Object.entries(q.filters)) p.set(`f.${k}`, v);
  if (q.showDeleted) p.set('deleted', '1');
  return p.toString();
}
