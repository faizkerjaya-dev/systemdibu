'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createRecord, updateRecord, setDeleted, importCsv, type ImportOutcome } from '@/server/masters';
import { getEntity, type EntityKey } from '@/lib/pure/entities.ts';
import type { RawInput } from '@/lib/pure/validate.ts';

export interface FormState {
  message?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
}

/** FormData → input mentah. Kotak semak yang tidak ditanda tidak dihantar oleh pelayar, jadi ditetapkan 'false'. */
function formInput(key: EntityKey, form: FormData, mode: 'create' | 'update'): RawInput {
  const def = getEntity(key)!;
  const out: RawInput = {};
  for (const f of def.fields) {
    if (form.has(f.name)) out[f.name] = String(form.get(f.name));
    else if (f.kind === 'boolean' && form.has(`__present_${f.name}`)) out[f.name] = 'false';
    else if (mode === 'create' && f.kind === 'boolean') out[f.name] = 'false';
  }
  return out;
}

function echo(form: FormData): Record<string, string> {
  const v: Record<string, string> = {};
  form.forEach((val, k) => { if (typeof val === 'string' && !k.startsWith('$')) v[k] = val; });
  return v;
}

export async function createAction(key: EntityKey, _prev: FormState, form: FormData): Promise<FormState> {
  const res = await createRecord(key, formInput(key, form, 'create'));
  if (!res.ok) return { message: res.error.message, fieldErrors: res.fieldErrors, values: echo(form) };
  revalidatePath(`/master/${key}`);
  redirect(`/master/${key}/${res.id}?saved=1`);
}

export async function updateAction(key: EntityKey, id: string, _prev: FormState, form: FormData): Promise<FormState> {
  const res = await updateRecord(key, id, formInput(key, form, 'update'), String(form.get('reason') ?? '') || undefined);
  if (!res.ok) return { message: res.error.message, fieldErrors: res.fieldErrors, values: echo(form) };
  revalidatePath(`/master/${key}`);
  redirect(`/master/${key}/${id}?saved=1`);
}

export async function deleteAction(key: EntityKey, id: string, restore: boolean, _prev: FormState, form: FormData): Promise<FormState> {
  const res = await setDeleted(key, id, !restore, String(form.get('reason') ?? ''));
  if (!res.ok) return { message: res.error.message, fieldErrors: res.fieldErrors };
  revalidatePath(`/master/${key}`);
  redirect(restore ? `/master/${key}/${id}?saved=1` : `/master/${key}`);
}

export interface ImportState {
  message?: string;
  outcome?: ImportOutcome;
  committed?: boolean;
}

export async function importAction(key: EntityKey, _prev: ImportState, form: FormData): Promise<ImportState> {
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return { message: 'Sila pilih fail CSV' };
  if (file.size > 5 * 1024 * 1024) return { message: 'Fail melebihi 5 MB' };
  const dryRun = form.get('mode') !== 'commit';
  const res = await importCsv(key, await file.text(), dryRun);
  if (!res.ok) return { message: res.error.message };
  if (!dryRun) revalidatePath(`/master/${key}`);
  return { outcome: res.outcome, committed: !dryRun };
}
