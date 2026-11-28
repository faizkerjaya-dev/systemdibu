'use client';
import { createBrowserClient } from '@supabase/ssr';

/** Klien pelayar (anon key + sesi pengguna). Hanya untuk log masuk/keluar dan Realtime. */
export function supabaseBrowser() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
}
