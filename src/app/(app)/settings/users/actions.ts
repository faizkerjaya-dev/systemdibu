'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { requirePermission, ForbiddenError } from '@/server/session';
import { mapDbError } from '@/lib/pure/errors.ts';

export interface UserFormState { message?: string; ok?: boolean }

const UUID = /^[0-9a-f-]{36}$/i;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

async function guarded<T>(code: string, fn: () => Promise<T>): Promise<T | UserFormState> {
  try {
    await requirePermission(code);
  } catch (e) {
    if (e instanceof ForbiddenError) return { message: 'Anda tiada kebenaran untuk tindakan ini' };
    throw e;
  }
  return fn();
}

/**
 * Jemput pengguna baharu: cipta akaun Supabase Auth (e-mel jemputan) dengan
 * service role, kemudian cipta profil melalui sesi pentadbir (RLS + audit).
 * Jika profil gagal, akaun auth dipadam semula supaya tiada akaun yatim.
 */
export async function inviteUser(_prev: UserFormState, form: FormData): Promise<UserFormState> {
  const result = await guarded('user.create', async () => {
    const session = await requirePermission('user.create');
    const email = String(form.get('email') ?? '').trim().toLowerCase();
    const displayName = String(form.get('display_name') ?? '').trim();
    const userType = String(form.get('user_type') ?? 'STAFF');
    const linkId = String(form.get('link_id') ?? '');
    if (!EMAIL.test(email)) return { message: 'E-mel tidak sah' };
    if (!displayName) return { message: 'Nama paparan wajib diisi' };
    if (!['STAFF', 'AGENT', 'DISTRIBUTOR'].includes(userType)) return { message: 'Jenis pengguna tidak sah' };
    if (userType !== 'STAFF' && !UUID.test(linkId)) return { message: 'Pilih akaun ejen/distributor yang dipautkan' };

    const admin = supabaseAdmin();
    const { data: invited, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback`,
    });
    if (inviteErr || !invited.user) return { message: 'Jemputan gagal: e-mel mungkin sudah didaftarkan' };

    const sb = await supabaseServer({ auditReason: 'Jemput pengguna' });
    const { error } = await sb.from('users').insert({
      id: invited.user.id,
      email,
      display_name: displayName,
      user_type: userType,
      employee_id: userType === 'STAFF' && UUID.test(linkId) ? linkId : null,
      agent_id: userType === 'AGENT' ? linkId : null,
      distributor_id: userType === 'DISTRIBUTOR' ? linkId : null,
      company_id: session.user.company_id,
    });
    if (error) {
      await admin.auth.admin.deleteUser(invited.user.id);
      return { message: mapDbError(error).message };
    }
    revalidatePath('/settings/users');
    redirect(`/settings/users/${invited.user.id}`);
  });
  return result as UserFormState;
}

export async function assignRole(userId: string, _prev: UserFormState, form: FormData): Promise<UserFormState> {
  const sb = await supabaseServer();
  const scope = String(form.get('scope_type') ?? 'ALL');
  const scopeId = String(form.get('scope_id') ?? '');
  const validTo = String(form.get('valid_to') ?? '');
  const { error } = await sb.rpc('assign_user_role', {
    p_user_id: userId,
    p_role_code: String(form.get('role_code') ?? ''),
    p_scope: scope,
    p_scope_id: UUID.test(scopeId) ? scopeId : null,
    p_valid_to: validTo || null,
    p_reason: String(form.get('reason') ?? '') || null,
  });
  if (error) return { message: mapDbError(error).message };
  revalidatePath(`/settings/users/${userId}`);
  return { ok: true, message: 'Peranan ditambah' };
}

export async function revokeRole(userId: string, userRoleId: string): Promise<void> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc('revoke_user_role', { p_user_role_id: userRoleId, p_reason: null });
  if (error) throw new Error(mapDbError(error).message);
  revalidatePath(`/settings/users/${userId}`);
}

export async function setActive(userId: string, active: boolean, _prev: UserFormState, form: FormData): Promise<UserFormState> {
  const reason = String(form.get('reason') ?? '').trim();
  if (!reason) return { message: 'Sebab wajib diisi' };
  const sb = await supabaseServer();
  const { error } = await sb.rpc('set_user_active', { p_user_id: userId, p_active: active, p_reason: reason });
  if (error) return { message: mapDbError(error).message };
  revalidatePath(`/settings/users/${userId}`);
  return { ok: true, message: active ? 'Pengguna diaktifkan' : 'Pengguna dinyahaktifkan' };
}
