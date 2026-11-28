# Sistem ERP Bersepadu — Fasa 1 (Asas Sistem)

Aplikasi pengurusan syarikat bersepadu: Next.js (App Router, TypeScript, Tailwind) + Supabase
(PostgreSQL, Auth, RLS). Fasa 1 membina asas yang digunakan oleh semua fasa seterusnya.

> Semua contoh data ditanda **(DEMO)**. Gantikan dengan data sebenar melalui import CSV sebelum go-live.

## Skop Fasa 1

| Bahagian | Status |
| --- | --- |
| Log masuk (Supabase Auth), jemputan pengguna, tetapkan kata laluan | Siap |
| 16 peranan sistem, 65 kebenaran, matriks boleh disunting, skop data (Semua / Jabatan / Gudang / Ditugaskan / Akaun sendiri) | Siap |
| Row Level Security pada semua jadual + semakan kebenaran di pelayan | Siap, diuji |
| Pengasingan tugas: tidak boleh mengubah peranan/status akaun sendiri; hanya Super Admin memberi SUPER_ADMIN | Siap, diuji |
| Data induk (16 entiti): jabatan, jawatan, syif, stesen kerja, pekerja, unit, kategori, SKU/item, gudang, lokasi, pembekal, kawasan, saluran jualan, pelanggan, ejen, distributor | Siap |
| Senarai (carian, penapis, susunan, paginasi pelayan), butiran, cipta/sunting, padam lembut & pulih, sejarah aktiviti | Siap |
| Import CSV (semak dahulu, kemudian import) & eksport CSV | Siap |
| Audit log tambah-sahaja (sebelum/selepas, pengguna, sebab), log masuk, tugasan peranan | Siap, diuji |
| Tetapan (13 kunci dengan validasi) & penomboran dokumen atomik | Siap, diuji |
| Portal ejen/distributor: profil akaun & katalog | Asas (order dalam Fasa 3) |
| REST API `/api/v1/{entity}` | Siap |

## Struktur

```
supabase/migrations/   9 migrasi SQL (skema, fungsi, RLS, audit, peranan, bootstrap)
supabase/seed/         demo_data.sql (DEMO sahaja)
supabase/tests/        ujian SQL (RLS, audit, fungsi, kekangan) + ujian serentak
src/lib/pure/          logik tulen bertest: kebenaran, definisi entiti, validasi, CSV, import, ralat, tetapan
src/server/            sesi & kebenaran, servis data induk
src/app/               halaman (staf, portal, tetapan, audit) & API
tests/unit/            ujian unit + ujian kontrak aplikasi ↔ pangkalan data
tests/e2e/             ujian Playwright untuk gate Fasa 1
docs/                  panduan deploy, ujian, status gate
```

## Mula pantas

```bash
npm install
cp .env.example .env.local          # isi URL & kunci Supabase
supabase link --project-ref <ref>   # atau supabase start untuk tempatan
supabase db push                    # jalankan 9 migrasi
npm run setup:company -- --code ACME --name "Syarikat Acme Sdn Bhd" \
  --admin-email admin@acme.my --admin-name "Pentadbir Sistem"
npm run dev
```

## Ujian

```bash
npm run test:unit   # 17 ujian logik tulen & kontrak skema (Node, tanpa pangkalan data)
npm run test:db     # 95 ujian SQL + 1 ujian serentak pada PostgreSQL sementara
npm run test:e2e    # Playwright (perlu persekitaran staging, lihat docs/TESTING.md)
```

Butiran: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) · [docs/TESTING.md](docs/TESTING.md) · [docs/PHASE1_STATUS.md](docs/PHASE1_STATUS.md)
