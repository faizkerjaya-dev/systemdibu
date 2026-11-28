'use client';
import { useActionState } from 'react';
import type { ImportState } from '@/app/(app)/master/[entity]/actions';

export function ImportForm({ action }: { action: (prev: ImportState, form: FormData) => Promise<ImportState> }) {
  const [state, formAction, pending] = useActionState<ImportState, FormData>(action, {});
  const rep = state.outcome?.report;
  const errorRows = rep?.rows.filter((r) => r.errors.length) ?? [];

  return (
    <>
      <form action={formAction} className="card flex flex-wrap items-end gap-3">
        <div className="min-w-64 flex-1">
          <label htmlFor="file" className="field-label">Fail CSV (maks. 2,000 baris, 5 MB)</label>
          <input id="file" name="file" type="file" accept=".csv,text/csv" required className="input py-2" />
        </div>
        <button className="btn" name="mode" value="check" disabled={pending}>1. Semak fail</button>
        <button className="btn btn-primary" name="mode" value="commit" disabled={pending || !rep || rep.validCount === 0 || state.committed}>
          2. Import baris yang sah
        </button>
      </form>

      {state.message && <p role="alert" className="rounded-lg bg-[#fbe6e4] px-3 py-2 text-sm text-[#9f2318]">{state.message}</p>}

      {rep && (
        <section className="card flex flex-col gap-3 text-sm" aria-live="polite">
          <p className="font-semibold">
            {state.committed
              ? `${state.outcome!.inserted} rekod diimport${state.outcome!.failed.length ? `, ${state.outcome!.failed.length} gagal semasa disimpan` : ''}.`
              : `${rep.validCount} baris sah, ${rep.errorCount} baris ada ralat. Tiada data ditulis lagi.`}
          </p>
          {rep.missingRequired.length > 0 && <p className="text-[#9f2318]">Lajur wajib tiada: {rep.missingRequired.join(', ')}</p>}
          {rep.unknownHeaders.length > 0 && <p className="text-quiet">Lajur diabaikan: {rep.unknownHeaders.join(', ')}</p>}
          {[...errorRows.map((r) => ({ row: r.rowNumber, msg: r.errors.join('; ') })),
            ...(state.outcome?.failed ?? []).map((f) => ({ row: f.rowNumber, msg: f.message }))].length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead><tr><th className="th">Baris</th><th className="th">Ralat</th></tr></thead>
                <tbody>
                  {errorRows.slice(0, 200).map((r) => <tr key={r.rowNumber}><td className="td">{r.rowNumber}</td><td className="td whitespace-normal">{r.errors.join('; ')}</td></tr>)}
                  {(state.outcome?.failed ?? []).map((f) => <tr key={`f${f.rowNumber}`}><td className="td">{f.rowNumber}</td><td className="td whitespace-normal">{f.message}</td></tr>)}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  );
}
