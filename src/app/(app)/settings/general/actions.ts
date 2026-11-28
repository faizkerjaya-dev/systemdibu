'use server';
import { revalidatePath } from 'next/cache';
import { supabaseServer } from '@/lib/supabase/server';
import { requirePermission, ForbiddenError } from '@/server/session';
import { settingDef, parseSettingInput } from '@/lib/pure/settings.ts';
import { mapDbError } from '@/lib/pure/errors.ts';

export interface SettingState { error?: string; saved?: boolean }

export async function saveSetting(key: string, _prev: SettingState, form: FormData): Promise<SettingState> {
  try { await requirePermission('settings.manage'); } catch (e) {
    if (e instanceof ForbiddenError) return { error: 'Anda tiada kebenaran' };
    throw e;
  }
  const def = settingDef(key);
  if (!def) return { error: 'Tetapan tidak dikenali' };
  const parsed = parseSettingInput(def, String(form.get('value') ?? ''));
  if (!parsed.ok) return { error: parsed.error };
  const sb = await supabaseServer({ auditReason: `Ubah tetapan ${key}` });
  const { data, error } = await sb.from('system_settings').update({ value: parsed.value }).eq('key', key).select('key');
  if (error) return { error: mapDbError(error).message };
  if (!data?.length) return { error: 'Tetapan tidak dijumpai atau tiada kebenaran' };
  revalidatePath('/settings/general');
  return { saved: true };
}
