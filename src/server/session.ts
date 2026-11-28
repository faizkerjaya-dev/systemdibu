import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import { PermissionSet, type PermissionGrant } from '@/lib/pure/permissions.ts';

export interface AppUser {
  id: string;
  company_id: string;
  user_type: 'STAFF' | 'AGENT' | 'DISTRIBUTOR';
  display_name: string;
  email: string;
  locale: 'ms' | 'en';
  employee_id: string | null;
  agent_id: string | null;
  distributor_id: string | null;
}

export interface Session {
  user: AppUser;
  perms: PermissionSet;
}

export class ForbiddenError extends Error {
  readonly code = 'FORBIDDEN';
  constructor(public readonly permission: string) {
    super('Anda tiada kebenaran untuk tindakan ini');
  }
}

/** Sesi semasa (di-cache bagi satu permintaan). null jika tidak log masuk atau tidak aktif. */
export const getSession = cache(async (): Promise<Session | null> => {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const [profile, grants] = await Promise.all([
    sb.from('users')
      .select('id, company_id, user_type, display_name, email, locale, is_active, employee_id, agent_id, distributor_id')
      .eq('id', user.id)
      .maybeSingle(),
    sb.rpc('my_permissions'),
  ]);
  if (!profile.data || !profile.data.is_active) return null;
  const { is_active: _ignored, ...u } = profile.data as AppUser & { is_active: boolean };
  return { user: u, perms: new PermissionSet((grants.data ?? []) as PermissionGrant[]) };
});

/** Untuk halaman: hantar ke /login jika tiada sesi. */
export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect('/login');
  return s;
}

/**
 * Semakan kebenaran di pelayan. Ini bukan satu-satunya benteng — RLS dalam
 * pangkalan data menolak juga — tetapi ia memberi mesej yang jelas lebih awal.
 */
export async function requirePermission(code: string): Promise<Session> {
  const s = await requireSession();
  if (!s.perms.has(code)) throw new ForbiddenError(code);
  return s;
}

/** Untuk halaman: papar 403 dan bukannya ralat. */
export async function requirePagePermission(code: string): Promise<Session> {
  const s = await requireSession();
  if (!s.perms.has(code)) redirect('/no-access');
  return s;
}
