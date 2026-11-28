import 'server-only';
import { createClient } from '@supabase/supabase-js';

/**
 * Klien service role — MEMINTAS RLS. Gunakan HANYA untuk:
 *  - menjemput pengguna baharu (auth.admin.inviteUserByEmail)
 *  - bootstrap syarikat
 * Setiap panggilan mesti didahului semakan kebenaran pengguna (requirePermission).
 * Kunci ini tidak pernah dihantar ke pelayar.
 */
export function supabaseAdmin() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY tidak ditetapkan');
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
