/**
 * Persediaan kali pertama: cipta Super Admin pertama + bootstrap syarikat.
 *
 *   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… \
 *   npm run setup:company -- --code ACME --name "Syarikat Acme Sdn Bhd" \
 *     --admin-email admin@acme.my --admin-name "Pentadbir Sistem"
 *
 * Super Admin menerima e-mel jemputan untuk menetapkan kata laluan.
 * Jalankan SEKALI bagi setiap syarikat. Data demo (pilihan, dev/staging sahaja):
 *   psql "$DATABASE_URL" -f supabase/seed/demo_data.sql   (perlukan --code DEMO)
 */
import { createClient } from '@supabase/supabase-js';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    code: { type: 'string' },
    name: { type: 'string' },
    'admin-email': { type: 'string' },
    'admin-name': { type: 'string' },
    'site-url': { type: 'string', default: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000' },
  },
});

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Tetapkan SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY');
for (const k of ['code', 'name', 'admin-email', 'admin-name'] as const) {
  if (!values[k]) throw new Error(`--${k} wajib`);
}

const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

const { data: invited, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(values['admin-email']!, {
  redirectTo: `${values['site-url']}/auth/callback`,
});
if (inviteErr || !invited.user) throw new Error(`Jemputan gagal: ${inviteErr?.message}`);

const { data: companyId, error } = await admin.rpc('bootstrap_company', {
  p_code: values.code,
  p_name: values.name,
  p_admin_user_id: invited.user.id,
  p_admin_email: values['admin-email'],
  p_admin_name: values['admin-name'],
});
if (error) {
  await admin.auth.admin.deleteUser(invited.user.id);
  throw new Error(`Bootstrap gagal: ${error.message}`);
}
console.log(`✔ Syarikat ${values.code} dicipta (${companyId}). Jemputan dihantar ke ${values['admin-email']}.`);
