// Ujian unit logik tulen (tiada pakej luar). Jalan: npm run test:unit
//   = node --test --experimental-strip-types tests/unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PermissionSet } from '../../src/lib/pure/permissions.ts';
import { ENTITIES, getEntity, listColumns } from '../../src/lib/pure/entities.ts';
import { validateRecord, coerceField, validateMerged } from '../../src/lib/pure/validate.ts';
import { parseListQuery, rangeOf, searchFilter, toSearchParams } from '../../src/lib/pure/list-query.ts';
import { parseCsv, parseCsvRows, toCsv, detectDelimiter } from '../../src/lib/pure/csv.ts';
import { mapDbError } from '../../src/lib/pure/errors.ts';
import { visibleNav, homePath } from '../../src/lib/pure/nav.ts';
import { buildImport } from '../../src/lib/pure/import.ts';

const items = ENTITIES.items;

test('PermissionSet: has / widestScope / scopeIds', () => {
  const p = new PermissionSet([
    { code: 'employee.view', scope_type: 'DEPARTMENT', scope_id: 'd1' },
    { code: 'employee.view', scope_type: 'DEPARTMENT', scope_id: 'd2' },
    { code: 'agent.view', scope_type: 'ASSIGNED', scope_id: null },
    { code: 'agent.view', scope_type: 'ALL', scope_id: null },
  ]);
  assert.equal(p.has('employee.view'), true);
  assert.equal(p.has('employee.edit'), false);
  assert.equal(p.widestScope('agent.view'), 'ALL');
  assert.equal(p.widestScope('employee.view'), 'DEPARTMENT');
  assert.deepEqual(p.scopeIds('employee.view', 'DEPARTMENT').sort(), ['d1', 'd2']);
  assert.equal(p.hasAny('x', 'agent.view'), true);
  assert.equal(p.hasAll('agent.view', 'x'), false);
});

test('validate: item barang siap mesti jejak luput & ada shelf life', () => {
  const r = validateRecord(items, { item_code: 'fg-1', name: 'Produk', item_type: 'FINISHED', base_uom_id: '00000000-0000-0000-0000-000000000001' }, { mode: 'create' });
  assert.equal(r.ok, false);
  assert.ok(r.errors.is_expiry_tracked);
  const ok = validateRecord(items, {
    item_code: 'fg-1', name: ' Produk ', item_type: 'Barang siap', base_uom_id: '00000000-0000-0000-0000-000000000001',
    is_expiry_tracked: 'on', shelf_life_days: '120',
  }, { mode: 'create' });
  assert.equal(ok.ok, true, JSON.stringify(ok.errors));
  assert.equal(ok.data.item_code, 'FG-1', 'kod ditukar ke huruf besar');
  assert.equal(ok.data.name, 'Produk', 'ruang dipangkas');
  assert.equal(ok.data.item_type, 'FINISHED', 'label enum diterima');
  assert.equal(ok.data.status, 'ACTIVE', 'nilai lalai digunakan');
  assert.equal(ok.data.is_lot_tracked, true, 'boolean lalai');
  assert.equal(ok.data.shelf_life_days, 120);
});

test('validate: format kod, emel, nombor, tarikh', () => {
  const code = items.fields.find((f) => f.name === 'item_code')!;
  assert.equal(coerceField(code, 'rm a')[1] !== null, true, 'ruang dalam kod ditolak');
  const sup = ENTITIES.suppliers;
  const r = validateRecord(sup, { name: 'Pembekal', email: 'salah', payment_terms_days: '400' }, { mode: 'create' });
  assert.ok(r.errors.email);
  assert.ok(r.errors.payment_terms_days);
  assert.equal(r.errors.supplier_code, undefined, 'kod kosong dibenarkan (nombor automatik)');
  const emp = ENTITIES.employees;
  const e = validateRecord(emp, { full_name: 'A', department_id: '00000000-0000-0000-0000-000000000001', join_date: '2026-02-30' }, { mode: 'create' });
  assert.ok(e.errors.join_date, 'tarikh 30 Feb ditolak');
  const e2 = validateRecord(emp, { full_name: 'A', department_id: '00000000-0000-0000-0000-000000000001', join_date: '2026-03-01', exit_date: '2026-01-01' }, { mode: 'create' });
  assert.ok(e2.errors.exit_date);
});

test('validate: medan approveOnly (had kredit) dilindungi', () => {
  const ag = ENTITIES.agents;
  const create = validateRecord(ag, { name: 'Ejen', credit_limit: '5000' }, { mode: 'create', canApprove: false });
  assert.ok(create.errors.credit_limit, 'tanpa kelulusan tidak boleh tetapkan had kredit');
  const upd = validateRecord(ag, { phone: '012-3456789', credit_limit: '999999' }, { mode: 'update', canApprove: false });
  assert.equal(upd.ok, true);
  assert.equal('credit_limit' in upd.data, false, 'had kredit diabaikan dalam kemas kini tanpa kelulusan');
  const upd2 = validateRecord(ag, { credit_limit: '1,234.567' }, { mode: 'update', canApprove: true });
  assert.equal(upd2.data.credit_limit, 1234.57, 'wang dibundarkan 2 tempat perpuluhan');
});

test('validate: mod update mengabaikan medan immutable & tidak dihantar', () => {
  const r = validateRecord(items, { item_code: 'NEW', name: 'Nama baharu' }, { mode: 'update' });
  assert.deepEqual(r.data, { name: 'Nama baharu' });
  const merged = validateMerged(items, { item_type: 'FINISHED', is_lot_tracked: true, is_expiry_tracked: true, shelf_life_days: 90 }, { shelf_life_days: null });
  assert.ok(merged.shelf_life_days, 'peraturan merentas medan disemak pada rekod gabungan');
});

test('list-query: senarai putih susunan & penapis, saiz halaman, carian selamat', () => {
  const q = parseListQuery(items, { sort: '-name', page: '3', size: '50', q: 'abc,(x)*', 'f.item_type': 'FINISHED', 'f.status': 'HACK', 'f.evil': '1' });
  assert.deepEqual(q.sort, { column: 'name', ascending: false });
  assert.equal(q.page, 3);
  assert.equal(q.pageSize, 50);
  assert.equal(q.q, 'abc x');
  assert.deepEqual(q.filters, { item_type: 'FINISHED' });
  assert.deepEqual(rangeOf(q), [100, 149]);
  const bad = parseListQuery(items, { sort: 'password; drop', size: '9999' });
  assert.equal(bad.sort.column, 'item_code', 'lajur tidak dikenali → susunan lalai');
  assert.equal(bad.pageSize, 25);
  assert.equal(searchFilter(items, 'ab'), 'item_code.ilike.%ab%,name.ilike.%ab%,barcode.ilike.%ab%');
  assert.match(toSearchParams(q, { page: 4 }), /page=4/);
});

test('csv: petikan, koma & baris baharu dalam petikan, BOM, pemisah ;', () => {
  const t = parseCsv('﻿kod sku;Nama\r\nA1;"Produk; ""Khas""\nbaris 2"\r\n\r\nA2;Biasa\r\n');
  assert.deepEqual(t.headers, ['kod_sku', 'nama']);
  assert.equal(t.rows.length, 2);
  assert.equal(t.rows[0].nama, 'Produk; "Khas"\nbaris 2');
  assert.equal(detectDelimiter('a,b,c'), ',');
  assert.throws(() => parseCsvRows('a,"b'), /petikan/);
  assert.throws(() => parseCsv('a,a\n1,2'), /berganda/);
  const out = toCsv(['a', 'b'], [{ a: '=SUM(A1)', b: 'x,y' }, { a: '-5', b: null }]);
  assert.equal(out, 'a,b\r\n\'=SUM(A1),"x,y"\r\n-5,\r\n', 'suntikan formula Excel dineutralkan');
});

test('errors: pemetaan ralat pangkalan data', () => {
  assert.deepEqual(mapDbError({ code: '23505', message: 'duplicate key value violates unique constraint "items_company_id_item_code_key"' }),
    { code: 'DUPLICATE', status: 409, message: 'Kod SKU sudah digunakan', field: 'item_code' });
  assert.equal(mapDbError({ code: '42501', message: 'new row violates row-level security policy for table "items"' }).code, 'FORBIDDEN');
  const f = mapDbError({ code: '42501', message: 'FORBIDDEN: memerlukan kebenaran agent.approve' });
  assert.equal(f.message.includes('agent.approve'), false, 'nama kebenaran dalaman tidak didedahkan');
  assert.equal(mapDbError({ code: 'P0001', message: 'SELF_ASSIGNMENT: tidak boleh' }).status, 403);
  assert.equal(mapDbError({ code: '23514', message: 'violates check constraint "items_minmax"' }).field, 'max_stock');
  assert.equal(mapDbError({ code: 'XX000', message: 'boom' }).code, 'INTERNAL');
});

test('nav: menu ikut kebenaran; laluan rumah', () => {
  const ag = new PermissionSet([{ code: 'portal.access', scope_type: 'OWN_ACCOUNT', scope_id: null }]);
  assert.deepEqual(visibleNav(ag), []);
  assert.equal(homePath(ag, 'AGENT'), '/portal');
  const po = new PermissionSet(['dashboard.view', 'item.view', 'supplier.view'].map((code) => ({ code, scope_type: 'ALL' as const, scope_id: null })));
  const labels = visibleNav(po).flatMap((g) => g.items.map((i) => i.label));
  assert.ok(labels.includes('Pembekal') && labels.includes('SKU / Item'));
  assert.equal(labels.includes('Pengguna'), false);
  assert.equal(homePath(po, 'STAFF'), '/dashboard');
  const none = new PermissionSet([]);
  assert.equal(homePath(none, 'STAFF'), '/no-access');
});

test('import: padan pengepala label/nama, rujukan, pendua dalam fail', () => {
  const kg = '00000000-0000-0000-0000-0000000000aa';
  const refs = { units: new Map([['kg', kg]]) };
  const table = parseCsv('Kod SKU,name,item_type,base_uom_id,lajur_lain\nRM-1,Bahan 1,RAW,KG,x\nRM-1,Bahan 1b,RAW,KG,x\nRM-2,Bahan 2,RAW,LITER,x\n,Tiada kod,RAW,KG,x\n');
  const rep = buildImport(items, table, refs);
  assert.deepEqual(rep.unknownHeaders, ['lajur_lain']);
  assert.equal(rep.rows[0].data?.base_uom_id, kg, 'kod unit ditukar kepada id');
  assert.match(rep.rows[1].errors.join(), /berulang/);
  assert.match(rep.rows[2].errors.join(), /LITER/);
  assert.match(rep.rows[3].errors.join(), /Kod SKU wajib/);
  assert.equal(rep.validCount, 1);
  assert.equal(rep.errorCount, 3);
  assert.equal(rep.rows[3].rowNumber, 5);
});

test('entities: setiap rujukan menunjuk ke entiti wujud; listColumns ada id', () => {
  for (const def of Object.values(ENTITIES)) {
    for (const f of def.fields) {
      if (f.kind === 'ref') assert.ok(getEntity(f.ref!.entity), `${def.key}.${f.name} → ${f.ref!.entity}`);
      if (f.kind === 'enum') assert.ok((f.options ?? []).length > 0, `${def.key}.${f.name} tiada pilihan`);
      if (f.defaultValue !== undefined && f.kind === 'enum') assert.ok(f.options!.some(([v]) => v === f.defaultValue));
    }
    assert.equal(listColumns(def)[0], 'id');
    assert.ok(def.fields.some((f) => f.name === def.labelField) || def.labelField === def.codeField, `${def.key}: labelField`);
  }
  assert.equal(getEntity('__proto__'), null);
});

import { SETTINGS, settingDef, parseSettingInput, settingToText } from '../../src/lib/pure/settings.ts';

test('settings: setiap kunci lalai bootstrap mempunyai definisi & nilai lalai lulus validasi', async () => {
  const { readFileSync } = await import('node:fs');
  const sql = readFileSync(new URL('../../supabase/migrations/20261128000900_bootstrap.sql', import.meta.url), 'utf8');
  const defaults = [...sql.matchAll(/\(v_company, '([a-z_.]+)', '([^']*)', '/g)].map((m) => [m[1], m[2]] as const);
  assert.ok(defaults.length >= 13);
  for (const [key, json] of defaults) {
    const def = settingDef(key);
    assert.ok(def, `tetapan ${key} tiada definisi`);
    const res = parseSettingInput(def!, settingToText(def!, JSON.parse(json)));
    assert.equal(res.ok, true, `${key}: ${JSON.stringify(res)}`);
  }
  assert.equal(SETTINGS.length, defaults.length, 'setiap definisi ada nilai lalai');
});

test('settings: input tidak sah ditolak, senarai disusun', () => {
  const exp = settingDef('inventory.expiry_alert_days')!;
  assert.deepEqual(parseSettingInput(exp, '30, 90 60 90'), { ok: true, value: [90, 60, 30] });
  assert.equal(parseSettingInput(exp, 'abc').ok, false);
  assert.equal(parseSettingInput(settingDef('kpi.score_floor')!, '1.5').ok, false);
  assert.equal(parseSettingInput(settingDef('batch.number_pattern')!, 'B-{YY}').ok, false);
  assert.equal(parseSettingInput(settingDef('purchase.po_approval_limits')!, '{"gm": 1}').ok, false);
  assert.equal(parseSettingInput(settingDef('company.fiscal_year_start_month')!, '13').ok, false);
});
