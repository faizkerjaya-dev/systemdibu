'use client';
import { useActionState } from 'react';
import Link from 'next/link';
import type { EntityDef, FieldDef } from '@/lib/pure/entities.ts';
import type { FormState } from '@/app/(app)/master/[entity]/actions';

export interface RefOption { id: string; label: string }

/**
 * Borang generik cipta / sunting. Validasi yang sama berjalan di pelayan
 * (validate.ts) dan dalam pangkalan data (CHECK/UNIQUE); ralat dipaparkan
 * sebaris di bawah medan berkaitan.
 */
export function MasterForm({ def, mode, action, initial, refs, canApprove, cancelHref }: {
  def: EntityDef;
  mode: 'create' | 'update';
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  initial: Record<string, unknown>;
  refs: Record<string, RefOption[]>;
  canApprove: boolean;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  const value = (f: FieldDef): string => {
    if (state.values && f.name in state.values) return state.values[f.name];
    const v = initial[f.name] ?? (mode === 'create' ? f.defaultValue : undefined);
    return v === null || v === undefined ? '' : String(v);
  };

  return (
    <form action={formAction} className="card flex flex-col gap-5" noValidate>
      {state.message && <p role="alert" className="rounded-lg bg-[#fbe6e4] px-3 py-2 text-sm text-[#9f2318]">{state.message}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {def.fields.map((f) => {
          const err = state.fieldErrors?.[f.name];
          const disabled = (mode === 'update' && f.immutable) || (f.approveOnly && !canApprove);
          const id = `fld-${f.name}`;
          const describedBy = [err ? `${id}-err` : '', f.help || f.patternHint ? `${id}-help` : ''].filter(Boolean).join(' ') || undefined;
          const common = { id, name: f.name, disabled, 'aria-invalid': Boolean(err), 'aria-describedby': describedBy };
          return (
            <div key={f.name} className={f.kind === 'textarea' ? 'md:col-span-2' : ''}>
              {f.kind === 'boolean' ? (
                <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
                  <input type="hidden" name={`__present_${f.name}`} value="1" />
                  <input type="checkbox" {...common} defaultChecked={value(f) === 'true'} className="h-5 w-5" />
                  {f.label}
                </label>
              ) : (
                <>
                  <label htmlFor={id} className="field-label">{f.label}{f.required && <span className="text-[#9f2318]"> *</span>}</label>
                  {f.kind === 'enum' ? (
                    <select {...common} defaultValue={value(f)} className={`input ${err ? 'input-error' : ''}`} required={f.required}>
                      {!f.required && <option value="">—</option>}
                      {f.options!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  ) : f.kind === 'ref' ? (
                    <select {...common} defaultValue={value(f)} className={`input ${err ? 'input-error' : ''}`} required={f.required}>
                      <option value="">{f.required ? 'Pilih…' : '—'}</option>
                      {(refs[f.name] ?? []).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                    </select>
                  ) : f.kind === 'textarea' ? (
                    <textarea {...common} defaultValue={value(f)} rows={3} maxLength={f.maxLength} className={`input py-2 ${err ? 'input-error' : ''}`} />
                  ) : (
                    <input
                      {...common}
                      defaultValue={value(f)}
                      required={f.required}
                      maxLength={f.maxLength}
                      type={f.kind === 'email' ? 'email' : f.kind === 'date' ? 'date' : f.kind === 'time' ? 'time'
                        : ['number', 'integer', 'money'].includes(f.kind) ? 'number' : f.kind === 'phone' ? 'tel' : 'text'}
                      step={f.kind === 'integer' ? 1 : f.kind === 'money' ? 0.01 : f.kind === 'number' ? 'any' : undefined}
                      min={f.min}
                      max={f.max}
                      inputMode={['number', 'integer', 'money'].includes(f.kind) ? 'decimal' : undefined}
                      className={`input ${f.kind === 'code' ? 'uppercase' : ''} ${err ? 'input-error' : ''}`}
                    />
                  )}
                </>
              )}
              {(f.help || f.patternHint) && <p id={`${id}-help`} className="mt-1 text-xs text-quiet">{f.help ?? f.patternHint}</p>}
              {f.approveOnly && !canApprove && <p className="mt-1 text-xs text-quiet">Hanya pelulus boleh mengubah medan ini.</p>}
              {err && <p id={`${id}-err`} className="mt-1 text-xs font-semibold text-[#9f2318]">{err}</p>}
            </div>
          );
        })}
      </div>
      {mode === 'update' && (
        <div>
          <label htmlFor="reason" className="field-label">Sebab perubahan (direkod dalam audit log)</label>
          <input id="reason" name="reason" className="input" maxLength={300} placeholder="Pilihan" />
        </div>
      )}
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? 'Menyimpan…' : 'Simpan'}</button>
        <Link href={cancelHref} className="btn">Batal</Link>
      </div>
    </form>
  );
}
