# Status Gate Fasa 1

Tarikh: 28 Nov 2026 · Versi: 0.1.0

## Kriteria gate (daripada roadmap)

| Kriteria | Bukti | Status |
| --- | --- | --- |
| Setiap peranan diuji: hanya nampak data sendiri (RLS) | `supabase/tests/10_rls_access.sql`: 45 ujian merentas 14 persona + pengasingan syarikat | Lulus (tempatan) |
| Setiap perubahan direkod dalam audit log | `11_audit_softdelete.sql`: 16 ujian (INSERT/UPDATE/SOFT_DELETE/RESTORE, sebab, tidak boleh diubah) | Lulus (tempatan) |
| Peraturan peranan & pengasingan tugas | `12_functions_rules.sql`: 34 ujian | Lulus (tempatan) |
| Tiada nombor dokumen berganda | `run_concurrency.sh`: 40 permintaan serentak → 40 nombor unik tanpa jurang | Lulus (tempatan) |
| Kod aplikasi sepadan dengan skema | `tests/unit/schema-contract.test.ts` | Lulus |
| Logik validasi, import, CSV, kebenaran | `tests/unit/pure.test.ts`: 13 ujian | Lulus |
| Data induk sebenar diimport dan disemak | UAT | **Belum** — perlukan data syarikat |
| Build & semakan jenis aplikasi Next.js | `npm run build`, `npm run typecheck` | **Belum dijalankan** — lihat nota |
| Ujian E2E | `tests/e2e/phase1.spec.ts` (6 senario) | **Belum dijalankan** — perlukan staging |

## Nota

- Persekitaran pembangunan semasa tiada akses rangkaian untuk memasang pakej npm. Lapisan
  pangkalan data diuji sepenuhnya pada PostgreSQL 16; logik tulen diuji dan disemak jenis
  (strict) dengan Node; semua fail TS/TSX lulus semakan sintaks. Langkah pertama selepas
  `npm install`: `npm run typecheck && npm run build`, dan betulkan apa-apa ralat jenis.
- Perbezaan daripada skema dokumen spesifikasi (disengajakan):
  - `products` / `skus` / `raw_materials` → satu jadual `items` (`item_type`).
  - `items.standard_cost` dan `employees.hourly_cost` tidak disimpan dalam Fasa 1; ia akan
    berada dalam jadual kos berasingan (Fasa 5) supaya ejen/distributor tidak boleh membacanya.
  - Validasi borang menggunakan modul tulen `src/lib/pure/validate.ts` (dikongsi klien/pelayan/import)
    dan bukan Zod; Zod boleh ditambah untuk borang transaksi Fasa 2+.
- Belum dalam Fasa 1 (mengikut roadmap): harga & senarai harga (Fasa 3), kos (Fasa 5),
  notifikasi e-mel/WhatsApp (Fasa 6), MFA dikuatkuasakan (tetapan Supabase).

## Perlu daripada syarikat sebelum UAT

1. Senarai jabatan & struktur organisasi
2. Senarai pengguna dan peranan masing-masing
3. Senarai SKU, pembekal, ejen, distributor (templat CSV boleh dimuat turun dari setiap halaman Import)
