import Link from 'next/link';
import { requirePagePermission } from '@/server/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { InviteForm } from './invite-form';

export const metadata = { title: 'Pengguna' };

export default async function UsersPage() {
  const s = await requirePagePermission('user.view');
  const sb = await supabaseServer();
  const [{ data: users }, { data: roles }] = await Promise.all([
    sb.from('users').select('id, email, display_name, user_type, is_active, last_login_at').order('display_name'),
    sb.from('user_roles').select('user_id, roles(name)'),
  ]);
  const rolesByUser = new Map<string, string[]>();
  for (const r of (roles ?? []) as unknown as Array<{ user_id: string; roles: { name: string } | null }>) {
    rolesByUser.set(r.user_id, [...(rolesByUser.get(r.user_id) ?? []), r.roles?.name ?? '?']);
  }

  let links: { employees: Array<{ id: string; label: string }>; agents: Array<{ id: string; label: string }>; distributors: Array<{ id: string; label: string }> } | null = null;
  if (s.perms.has('user.create')) {
    const [e, a, d] = await Promise.all([
      sb.from('employees').select('id, employee_no, full_name').is('deleted_at', null).order('full_name'),
      sb.from('agents').select('id, agent_code, name').is('deleted_at', null).order('agent_code'),
      sb.from('distributors').select('id, distributor_code, company_name').is('deleted_at', null).order('distributor_code'),
    ]);
    links = {
      employees: (e.data ?? []).map((x) => ({ id: x.id, label: `${x.employee_no} · ${x.full_name}` })),
      agents: (a.data ?? []).map((x) => ({ id: x.id, label: `${x.agent_code} · ${x.name}` })),
      distributors: (d.data ?? []).map((x) => ({ id: x.id, label: `${x.distributor_code} · ${x.company_name}` })),
    };
  }

  return (
    <>
      <PageHeader title="Pengguna" subtitle={`${users?.length ?? 0} pengguna`} crumbs={[{ label: 'Sistem' }, { label: 'Pengguna' }]} />
      {links && <InviteForm links={links} />}
      <section className="card overflow-x-auto p-0">
        <table className="w-full border-collapse">
          <thead><tr><th className="th">Nama</th><th className="th">E-mel</th><th className="th">Jenis</th><th className="th">Peranan</th><th className="th">Log masuk terakhir</th><th className="th">Status</th></tr></thead>
          <tbody>
            {(users ?? []).map((u) => (
              <tr key={u.id} className="hover:bg-canvas">
                <td className="td"><Link className="font-semibold text-accent hover:underline" href={`/settings/users/${u.id}`}>{u.display_name}</Link></td>
                <td className="td">{u.email}</td>
                <td className="td">{u.user_type === 'STAFF' ? 'Staf' : u.user_type === 'AGENT' ? 'Ejen' : 'Distributor'}</td>
                <td className="td whitespace-normal">{(rolesByUser.get(u.id) ?? []).join(', ') || <span className="text-quiet">Tiada peranan</span>}</td>
                <td className="td">{u.last_login_at ? new Date(u.last_login_at).toLocaleString('ms-MY') : '—'}</td>
                <td className="td"><StatusBadge value={u.is_active ? 'ACTIVE' : 'INACTIVE'} label={u.is_active ? 'Aktif' : 'Tidak aktif'} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
