# CLAUDE.md — Sistem ERP Bersepadu

Arahan tetap untuk Claude Code dalam repositori ini.

## Konteks projek
- ERP bersepadu untuk syarikat pengeluaran (kilang → inventori → jualan → e-commerce → kewangan → KPI).
- Dibina dalam 6 fasa. **Fasa 1 (asas sistem) sudah ditulis**; status gate dalam `docs/PHASE1_STATUS.md`.
- Spesifikasi penuh: `docs/reference/Spesifikasi_Teknikal_ERP_Bersepadu_v0.1.pdf` (skema, RBAC, aliran kerja, formula, API, ujian).
- Jadual KPI (formula & pemberat): `docs/reference/Jadual_Kiraan_KPI_ERP.xlsx`.
- Bahasa antara muka & mesej ralat: Bahasa Melayu. Nama kod, jadual, lajur: Inggeris snake_case.
- Semua data contoh mesti ditanda "(DEMO)". Jangan reka data sebenar syarikat.

## Stack
Next.js 15 (App Router) · React 19 · TypeScript strict · Tailwind 4 · Supabase (PostgreSQL 16, Auth, RLS) · Node 22.

## Perintah
```bash
npm install
npm run typecheck      # tsc --noEmit
npm run build
npm run test:unit      # node --test (logik tulen + kontrak skema)
npm run test:db        # PostgreSQL sementara: migrasi + ujian RLS/audit/fungsi + ujian serentak
npm run test:e2e       # Playwright (perlu staging)
```
Dalam sesi cloud: PostgreSQL 16 sudah dipasang tetapi tidak berjalan; `scripts/test-db.sh` memulakan kluster sendiri.

## Peraturan seni bina (WAJIB)
1. **Logik perniagaan di pelayan.** Kebenaran disemak dengan `requirePermission()` DAN RLS dalam pangkalan data. Jangan bergantung pada UI sahaja.
2. **Setiap jadual baharu**: `company_id`, lajur standard, RLS diaktifkan, polisi ditulis, trigger audit. Tambah ujian dalam `supabase/tests/`.
3. **Jangan ubah migrasi yang sudah wujud**; tambah migrasi baharu (`supabase/migrations/<timestamp>_<nama>.sql`).
4. **Stok (Fasa 2)**: baki hanya melalui ledger `stock_movements` (tambah sahaja) dan satu fungsi `post_stock_movement()` yang atomik + idempotent. Tiada medan stok yang boleh disunting terus.
5. **BOM berversi**: Work Order menyimpan versi BOM ketika dicipta.
6. **Batch barang siap** kekal `QUARANTINE` sehingga QC lulus; FEFO untuk peruntukan.
7. **Kewangan**: bezakan GMV, Gross Sales, Net Sales, Settlement, Payout, Profit.
8. **Pengasingan tugas**: pencipta dokumen tidak boleh meluluskannya sendiri.
9. **Tiada rahsia di frontend.** Kunci service role hanya dalam `src/lib/supabase/admin.ts` (`server-only`).
10. Logik tulen (tanpa import luar) dalam `src/lib/pure/` dengan ujian dalam `tests/unit/`.
11. Jangan cipta integrasi palsu. Jika API platform belum ada credentials, bina adapter + mock dan nyatakan dengan jelas.

## Cara kerja
- Satu fasa pada satu masa. Jalankan semua ujian selepas setiap perubahan; jangan tinggalkan laluan atau hubungan pangkalan data yang rosak.
- Kemas kini `docs/PHASE<n>_STATUS.md` dengan bukti ujian setiap gate.
- Tanya hanya jika benar-benar menghalang; selain itu ambil keputusan munasabah dan catat dalam dokumen status.
