'use client';
import { useActionState, useState } from 'react';
import { assignRole, setActive, type UserFormState } from '../actions';

type Opt = { id: string; name: string };

export function RoleForms({ userId, userType, isActive, roles, departments, warehouses }: {
  userId: string;
  userType: 'STAFF' | 'AGENT' | 'DISTRIBUTOR';
  isActive: boolean;
  roles: Array<{ code: string; name: string }>;
  departments: Opt[];
  warehouses: Opt[];
}) {
  const [state, action, pending] = useActionState<UserFormState, FormData>(assignRole.bind(null, userId), {});
  const [actState, actAction] = useActionState<UserFormState, FormData>(setActive.bind(null, userId, !isActive), {});
  const portal = userType !== 'STAFF';
  const [scope, setScope] = useState(portal ? 'OWN_ACCOUNT' : 'ALL');
  const available = roles.filter((r) => (portal ? r.code === userType : !['AGENT', 'DISTRIBUTOR'].includes(r.code)));

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form action={action} className="card flex flex-col gap-3">
        <h2 className="font-display text-lg font-semibold">Tambah peranan</h2>
        <div>
          <label htmlFor="role_code" className="field-label">Peranan</label>
          <select id="role_code" name="role_code" className="input" required>
            {available.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="scope_type" className="field-label">Skop data</label>
          <select id="scope_type" name="scope_type" className="input" value={scope} onChange={(e) => setScope(e.target.value)} disabled={portal}>
            {portal ? <option value="OWN_ACCOUNT">Akaun sendiri</option> : <>
              <option value="ALL">Semua</option><option value="DEPARTMENT">Jabatan tertentu</option>
              <option value="WAREHOUSE">Gudang tertentu</option><option value="ASSIGNED">Yang ditugaskan sahaja</option>
            </>}
          </select>
          {portal && <input type="hidden" name="scope_type" value="OWN_ACCOUNT" />}
        </div>
        {(scope === 'DEPARTMENT' || scope === 'WAREHOUSE') && (
          <div>
            <label htmlFor="scope_id" className="field-label">{scope === 'DEPARTMENT' ? 'Jabatan' : 'Gudang'}</label>
            <select id="scope_id" name="scope_id" className="input" required>
              {(scope === 'DEPARTMENT' ? departments : warehouses).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </div>
        )}
        <div><label htmlFor="valid_to" className="field-label">Sah hingga (pilihan)</label><input id="valid_to" name="valid_to" type="date" className="input" /></div>
        <div><label htmlFor="reason" className="field-label">Sebab (direkod dalam audit)</label><input id="reason" name="reason" className="input" maxLength={300} /></div>
        {state.message && <p role="status" className={`text-sm ${state.ok ? 'text-[#1b6b3c]' : 'text-[#9f2318]'}`}>{state.message}</p>}
        <button className="btn btn-primary" disabled={pending}>Tambah peranan</button>
      </form>

      <form action={actAction} className="card flex flex-col gap-3">
        <h2 className="font-display text-lg font-semibold">{isActive ? 'Nyahaktifkan akaun' : 'Aktifkan semula akaun'}</h2>
        <p className="text-sm text-quiet">{isActive ? 'Pengguna kehilangan semua akses serta-merta. Sejarah transaksinya kekal.' : 'Pengguna boleh log masuk semula dengan peranan sedia ada.'}</p>
        <div><label htmlFor="act-reason" className="field-label">Sebab (wajib)</label><input id="act-reason" name="reason" className="input" required maxLength={300} /></div>
        {actState.message && <p role="status" className={`text-sm ${actState.ok ? 'text-[#1b6b3c]' : 'text-[#9f2318]'}`}>{actState.message}</p>}
        <button className={isActive ? 'btn btn-danger' : 'btn btn-primary'}>{isActive ? 'Nyahaktifkan' : 'Aktifkan'}</button>
      </form>
    </div>
  );
}
