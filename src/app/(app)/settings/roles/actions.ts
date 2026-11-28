'use server';
import { revalidatePath } from 'next/cache';
import { supabaseServer } from '@/lib/supabase/server';
import { requirePermission } from '@/server/session';
import { mapDbError } from '@/lib/pure/errors.ts';

/** Beri / tarik balik satu kebenaran daripada peranan (RLS: role.manage). */
export async function togglePermission(roleId: string, permissionId: string, grant: boolean): Promise<void> {
  await requirePermission('role.manage');
  const sb = await supabaseServer({ auditReason: grant ? 'Beri kebenaran kepada peranan' : 'Tarik balik kebenaran daripada peranan' });
  const { error } = grant
    ? await sb.from('role_permissions').insert({ role_id: roleId, permission_id: permissionId })
    : await sb.from('role_permissions').delete().eq('role_id', roleId).eq('permission_id', permissionId);
  if (error && error.code !== '23505') throw new Error(mapDbError(error).message);
  revalidatePath('/settings/roles');
}
