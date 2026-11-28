# Panduan Ujian

## Lapisan ujian

| Lapisan | Perintah | Keperluan | Liputan |
| --- | --- | --- | --- |
| Unit & kontrak | `npm run test:unit` | Node 22.6+ | Kebenaran, validasi, CSV, import, ralat, tetapan; setiap entiti/medan/kebenaran dalam kod wujud dalam migrasi |
| Pangkalan data | `npm run test:db` | PostgreSQL 15+ tempatan | RLS untuk 14 persona, audit, soft delete, penomboran, peraturan peranan, kekangan; 40 permintaan serentak |
| Hujung-ke-hujung | `npm run test:e2e` | Staging + pengguna ujian | Log masuk, cipta/sunting SKU + audit, pendua, portal ejen, skop sales executive |

## Ujian pangkalan data

`scripts/test-db.sh` mencipta kluster PostgreSQL sementara, memuatkan shim Supabase
(`supabase/tests/00_supabase_shim.sql`: skema `auth`, `auth.uid()`, peranan), menjalankan
semua migrasi, memuatkan persona (`01_fixtures.sql`), kemudian setiap fail `1*.sql`.
Setiap baris output `ok - …` / `not ok - …`; skrip gagal jika ada `not ok`.

Persona: `admin` (Super Admin), `ceo`, `gm`, `hr`, `dm` (Department Manager, jabatan Pemprosesan),
`op` (operator), `wh` (gudang), `po` (procurement), `sm`, `se` (sales executive, ditugaskan AG-0001 & AG-0003),
`fn`, `agent1`, `agent2`, `dist1`, `noroles`, dan `other` (syarikat kedua, untuk ujian pengasingan).

Menambah ujian: tulis `supabase/tests/1X_nama.sql` dalam `begin; … rollback;`, gunakan
`set local role authenticated; select tst.login('<persona>');` dan `tst.ok()`, `tst.throws()`, `tst.affected()`.

## Ujian E2E (staging)

1. Bootstrap syarikat `DEMO`, muatkan `demo_data.sql`.
2. Cipta pengguna ujian dengan kata laluan sama (`E2E_PASSWORD`) dan peranan seperti persona di atas.
3. `E2E_BASE_URL=https://staging… E2E_PASSWORD=… npm run test:e2e`

## Senarai semak UAT Fasa 1 (pengguna sebenar)

- [ ] Setiap ketua jabatan log masuk dan hanya melihat menu/data yang sepatutnya
- [ ] HR mengimport senarai pekerja sebenar; ralat baris dibetulkan dan diimport semula
- [ ] Data induk sebenar (SKU, pembekal, ejen, distributor) diimport dan disemak
- [ ] Pentadbir menukar satu tetapan dan melihatnya dalam audit log
- [ ] Ejen ujian log masuk ke portal dan hanya melihat akaun sendiri
- [ ] Super Admin menyemak matriks peranan dan meluluskannya
