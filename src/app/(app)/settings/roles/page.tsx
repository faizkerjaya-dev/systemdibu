import { Fragment } from 'react';
import { requirePagePermission } from '@/server/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui/page-header';
import { togglePermission } from './actions';

export const metadata = { title: 'Peranan & kebenaran' };

/**
 * Matriks peranan × kebenaran. Pemegang role.manage boleh menanda/menyahtanda;
 * setiap perubahan direkod dalam audit log (trigger pada role_permissions).
 */
export default async function RolesPage() {
  const s = await requirePagePermission('role.view');
  const sb = await supabaseServer();
  const [{ data: roles }, { data: perms }, { data: links }] = await Promise.all([
    sb.from('roles').select('id, code, name, is_system').order('name'),
    sb.from('permissions').select('id, code, module, action, description').order('code'),
    sb.from('role_permissions').select('role_id, permission_id'),
  ]);
  const has = new Set((links ?? []).map((l) => `${l.role_id}:${l.permission_id}`));
  const modules = [...new Set((perms ?? []).map((p) => p.module))];
  const canManage = s.perms.has('role.manage');

  return (
    <>
      <PageHeader title="Peranan & kebenaran" subtitle={canManage ? 'Klik sel untuk memberi atau menarik balik kebenaran. Perubahan berkuat kuasa serta-merta dan diaudit.' : 'Paparan sahaja.'}
        crumbs={[{ label: 'Sistem' }, { label: 'Peranan & kebenaran' }]} />
      <section className="card overflow-x-auto p-0">
        <table className="border-collapse text-xs">
          <thead className="sticky top-0 bg-white">
            <tr>
              <th className="th sticky left-0 bg-white">Kebenaran</th>
              {(roles ?? []).map((r) => <th key={r.id} className="th [writing-mode:vertical-rl] rotate-180 py-3" title={r.code}>{r.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {modules.map((m) => (
              <Fragment key={m}>
                <tr><td colSpan={(roles?.length ?? 0) + 1} className="bg-canvas px-3 py-1.5 font-semibold uppercase tracking-wide text-quiet">{m}</td></tr>
                {(perms ?? []).filter((p) => p.module === m).map((p) => (
                  <tr key={p.id}>
                    <td className="td sticky left-0 bg-white font-mono">{p.code}</td>
                    {(roles ?? []).map((r) => {
                      const on = has.has(`${r.id}:${p.id}`);
                      return (
                        <td key={r.id} className="td text-center">
                          {canManage ? (
                            <form action={togglePermission.bind(null, r.id, p.id, !on)}>
                              <button type="submit" aria-label={`${on ? 'Tarik balik' : 'Beri'} ${p.code} untuk ${r.name}`} aria-pressed={on}
                                className={`h-7 w-7 rounded ${on ? 'bg-accent text-white' : 'border border-line text-transparent hover:text-quiet'}`}>✓</button>
                            </form>
                          ) : on ? <span aria-label="Ya">✓</span> : <span className="text-line" aria-label="Tidak">·</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
