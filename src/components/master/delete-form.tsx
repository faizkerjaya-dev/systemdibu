'use client';
import { useActionState, useState } from 'react';
import type { FormState } from '@/app/(app)/master/[entity]/actions';

/** Padam (soft delete) atau pulihkan, dengan pengesahan dan sebab wajib (diaudit). */
export function DeleteForm({ action, restore, label }: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  restore: boolean;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  if (!open) {
    return <button type="button" className={restore ? 'btn' : 'btn text-[#9f2318]'} onClick={() => setOpen(true)}>{restore ? 'Pulihkan' : 'Padam'}</button>;
  }
  return (
    <form action={formAction} role="dialog" aria-label={restore ? 'Sahkan pemulihan' : 'Sahkan pemadaman'} className="card flex w-full flex-col gap-3 border-[#9f2318]">
      <p className="text-sm font-semibold">{restore ? `Pulihkan ${label}?` : `Padam ${label}? Rekod disembunyikan tetapi sejarahnya kekal dan boleh dipulihkan.`}</p>
      <div>
        <label htmlFor="del-reason" className="field-label">Sebab (wajib)</label>
        <input id="del-reason" name="reason" required minLength={3} maxLength={300} className="input" />
      </div>
      {state.message && <p role="alert" className="text-sm text-[#9f2318]">{state.message}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={restore ? 'btn btn-primary' : 'btn btn-danger'}>{restore ? 'Pulihkan' : 'Padam'}</button>
        <button type="button" className="btn" onClick={() => setOpen(false)}>Batal</button>
      </div>
    </form>
  );
}
