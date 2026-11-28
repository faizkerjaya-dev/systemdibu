import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

/** Header HTTP hanya menerima ISO-8859-1; buang aksara lain dan hadkan panjang. */
function headerSafe(s: string): string {
  return s.replace(/[^\x20-\x7E -ÿ]/g, '?').slice(0, 300);
}

/**
 * Klien Supabase untuk Server Components, Server Actions dan Route Handlers.
 * Menggunakan sesi pengguna (JWT dalam cookie), jadi RLS dikuatkuasakan.
 * `auditReason` dihantar sebagai header x-audit-reason dan disimpan dalam audit_logs.
 */
export async function supabaseServer(opts: { auditReason?: string } = {}) {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Dipanggil dari Server Component: middleware yang menyegarkan sesi.
          }
        },
      },
      global: { headers: opts.auditReason ? { 'x-audit-reason': headerSafe(opts.auditReason) } : {} },
    },
  );
}
