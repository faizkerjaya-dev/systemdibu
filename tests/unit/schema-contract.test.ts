// Ujian kontrak aplikasi ↔ pangkalan data: memastikan setiap jadual, lajur dan
// kebenaran yang dirujuk oleh kod aplikasi benar-benar wujud dalam migrasi.
// Menghalang "broken routes" dan medan borang yang tidak wujud.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ENTITIES } from '../../src/lib/pure/entities.ts';
import { PHASE_1_NAV } from '../../src/lib/pure/nav.ts';

const dir = join(import.meta.dirname, '../../supabase/migrations');
const sql = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');

/** Ekstrak lajur bagi setiap "create table public.X ( … );" */
function tableColumns(): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const re = /create table public\.(\w+) \(([\s\S]*?)\n\);/g;
  for (const m of sql.matchAll(re)) {
    const cols = new Set<string>();
    for (const line of m[2].split('\n')) {
      const c = line.trim().match(/^([a-z_]+)\s+(uuid|text|int|smallint|bigint|bigserial|boolean|numeric|date|time|timestamptz|jsonb|char|inet|public\.)/);
      if (c) cols.add(c[1]);
    }
    out.set(m[1], cols);
  }
  return out;
}

const catalog = new Set([...sql.matchAll(/\('([a-z_]+\.[a-z_]+)', '[a-z_]+', '[A-Z]+'/g)].map((m) => m[1]));

test('setiap entiti → jadual wujud & setiap medan → lajur wujud', () => {
  const tables = tableColumns();
  for (const def of Object.values(ENTITIES)) {
    const cols = tables.get(def.table);
    assert.ok(cols, `jadual ${def.table} tiada dalam migrasi`);
    for (const f of def.fields) assert.ok(cols!.has(f.name), `${def.table}.${f.name} tiada dalam migrasi`);
    for (const s of def.searchFields) assert.ok(cols!.has(s), `${def.table}.${s} (carian) tiada`);
    if (def.softDelete) assert.ok(cols!.has('deleted_at'), `${def.table} tiada deleted_at`);
  }
});

test('setiap kebenaran yang digunakan aplikasi wujud dalam katalog', () => {
  assert.ok(catalog.size >= 60, `katalog kebenaran terlalu kecil: ${catalog.size}`);
  for (const def of Object.values(ENTITIES)) {
    for (const a of ['view', 'create', 'edit']) assert.ok(catalog.has(`${def.permission}.${a}`), `${def.permission}.${a}`);
    if (def.softDelete) assert.ok(catalog.has(`${def.permission}.delete`), `${def.permission}.delete`);
  }
  for (const g of PHASE_1_NAV) for (const i of g.items) {
    for (const p of [i.permission].flat()) assert.ok(catalog.has(p), `nav ${i.label}: ${p}`);
  }
});

test('jenis dokumen penomboran yang dirujuk wujud dalam bootstrap', () => {
  for (const def of Object.values(ENTITIES)) {
    if (def.numberSequence) assert.match(sql, new RegExp(`'${def.numberSequence}',\\s+'`), `corak ${def.numberSequence}`);
  }
});

test('setiap jadual public mempunyai RLS diaktifkan (melalui gelung migrasi 06)', () => {
  assert.match(sql, /alter table public\.%I enable row level security/);
  assert.doesNotMatch(sql, /disable row level security/i);
});
