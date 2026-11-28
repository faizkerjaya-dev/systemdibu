'use client';
import { useActionState, useState } from 'react';
import { inviteUser, type UserFormState } from './actions';

type Opt = { id: string; label: string };

export function InviteForm({ links }: { links: { employees: Opt[]; agents: Opt[]; distributors: Opt[] } }) {
  const [state, action, pending] = useActionState<UserFormState, FormData>(inviteUser, {});
  const [type, setType] = useState<'STAFF' | 'AGENT' | 'DISTRIBUTOR'>('STAFF');
  const opts = type === 'STAFF' ? links.employees : type === 'AGENT' ? links.agents : links.distributors;
  return (
    <details className="card">
      <summary className="cursor-pointer font-semibold">Jemput pengguna baharu</summary>
      <form action={action} className="mt-4 grid gap-4 md:grid-cols-2">
        <div><label htmlFor="inv-email" className="field-label">E-mel *</label><input id="inv-email" name="email" type="email" required className="input" /></div>
        <div><label htmlFor="inv-name" className="field-label">Nama paparan *</label><input id="inv-name" name="display_name" required className="input" /></div>
        <div>
          <label htmlFor="inv-type" className="field-label">Jenis pengguna</label>
          <select id="inv-type" name="user_type" className="input" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            <option value="STAFF">Staf</option><option value="AGENT">Ejen (portal)</option><option value="DISTRIBUTOR">Distributor (portal)</option>
          </select>
        </div>
        <div>
          <label htmlFor="inv-link" className="field-label">{type === 'STAFF' ? 'Rekod pekerja (pilihan)' : 'Akaun dipautkan *'}</label>
          <select id="inv-link" name="link_id" className="input" required={type !== 'STAFF'}>
            <option value="">—</option>
            {opts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </div>
        {state.message && <p role="alert" className="text-sm text-[#9f2318] md:col-span-2">{state.message}</p>}
        <div className="md:col-span-2">
          <button className="btn btn-primary" disabled={pending}>{pending ? 'Menghantar…' : 'Hantar jemputan'}</button>
          <p className="mt-2 text-xs text-quiet">Pengguna menerima e-mel untuk menetapkan kata laluan. Peranan diberi selepas jemputan, di halaman pengguna.</p>
        </div>
      </form>
    </details>
  );
}
