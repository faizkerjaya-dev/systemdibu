# Panduan Deploy

## 1. Supabase

1. Cipta projek Supabase (rantau Singapore, `ap-southeast-1`, untuk latensi terendah dari Malaysia).
2. **Authentication › Providers:** aktifkan Email; matikan "Allow new users to sign up" (pengguna hanya melalui jemputan).
3. **Authentication › URL configuration:** Site URL = domain aplikasi; tambah `https://<domain>/auth/callback` dalam Redirect URLs.
4. Jalankan migrasi:
   ```bash
   supabase link --project-ref <ref>
   supabase db push
   ```
5. Bootstrap syarikat dan Super Admin pertama (sekali sahaja):
   ```bash
   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<kunci> \
   npm run setup:company -- --code ACME --name "Syarikat Acme Sdn Bhd" \
     --admin-email admin@acme.my --admin-name "Pentadbir Sistem" --site-url https://<domain>
   ```
6. (Staging sahaja) data demo: bootstrap dengan `--code DEMO`, kemudian
   `psql "$DATABASE_URL" -f supabase/seed/demo_data.sql`.

## 2. Aplikasi (Vercel)

1. Import repositori ke Vercel (Framework: Next.js, Node 22).
2. Pembolehubah persekitaran:

   | Nama | Nilai | Nota |
   | --- | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` | awam |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key | awam, dilindungi RLS |
   | `SUPABASE_SERVICE_ROLE_KEY` | service role key | **rahsia pelayan**, untuk jemputan pengguna sahaja |
   | `NEXT_PUBLIC_SITE_URL` | `https://<domain>` | pautan dalam e-mel jemputan |

3. Deploy. Persekitaran: `dev` → `staging` (data DEMO) → `production`. Migrasi hanya melalui CI/`supabase db push`, tidak pernah melalui dashboard.

Alternatif tanpa Vercel: `npm run build && npm start` di belakang proksi HTTPS (cth. Cloudways/VPS Node 22).

## 3. Sandaran & pemulihan

- Supabase Pro: sandaran harian automatik + Point-in-Time Recovery (aktifkan add-on PITR untuk RPO ≤ 5 minit).
- Mingguan: `pg_dump --format=custom "$DATABASE_URL" > erp-$(date +%F).dump` ke storan luar yang disulitkan.
- Ujian pemulihan setiap suku tahun: `pg_restore --no-owner -d <db-ujian> erp-YYYY-MM-DD.dump`, kemudian jalankan `npm run test:db` terhadap salinan skema untuk mengesahkan integriti.
- Sasaran: RPO ≤ 24 jam (≤ 5 minit dengan PITR), RTO ≤ 4 jam.

## 4. Keselamatan

- Kunci service role tidak pernah mempunyai awalan `NEXT_PUBLIC_` dan hanya dibaca oleh `src/lib/supabase/admin.ts` (`server-only`).
- Semua jadual `public` mempunyai RLS; peranan `authenticated` tidak boleh `DELETE`. Audit log tidak boleh diubah walaupun oleh superuser.
- Aktifkan MFA dalam Supabase Auth untuk akaun Super Admin, CEO, GM dan Kewangan.
