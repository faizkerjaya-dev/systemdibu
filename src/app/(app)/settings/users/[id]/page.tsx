import { notFound } from 'next/navigation';
import { requirePagePermission } from '@/server/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { RoleForms } from './role-forms';
import { revokeRole } from '../actions';

const SCOPE_LABEL: Record<string, string> = {
  ALL: 'Semua', DEPARTMENT: 'Jabatan', WAREHOUSE: 'Gudang', ASSIGNED: 'Yang ditugaskan', OWN_ACCOUNT: 'Akaun sendiri',
};

export default async function UserDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const s = await requirePagePermission('user.view');
  const sb = await supabaseServer();
  const { data: u } = await sb.from('users').select('id, email, display_name, user_type, is_active, last_login_at').eq('id', id).maybeSingle();
  if (!u) notFound();
  const [{ data: grants }, { data: roles }, { data: depts }, { data: whs }] = await Promise.all([
    sb.from('user_roles').select('id, scope_type, scope_id, valid_from, valid_to, roles(code, name)').eq('user_id', id),
    sb.from('roles').select('code, name').order('name'),
    sb.from('departments').select('id, name').is('deleted_at', null).order('name'),
    sb.from('warehouses').select('id, name').is('deleted_at', null).order('name'),
  ]);
  const self = id === s.user.id;
  const canManage = s.perms.has('user.manage') && !self;
  const scopeName = (t: string, sid: string | null) =>
    t === 'DEPARTMENT' ? depts?.find((d) => d.id === sid)?.name : t === 'WAREHOUSE' ? whs?.find((w) => w.id === sid)?.name : null;

  return (
    <>
      <PageHeader title={u.display_name} subtitle={u.email} crumbs={[{ label: 'Sistem' }, { label: 'Pengguna', href: '/settings/users' }, { label: u.display_name }]}
        actions={<StatusBadge value={u.is_active ? 'ACTIVE' : 'INACTIVE'} label={u.is_active ? 'Aktif' : 'Tidak aktif'} />} />
      {self && <p className="rounded-lg bg-[#fceedf] px-3 py-2 text-sm text-[#8f4210]">Ini akaun anda. Peranan dan status akaun sendiri hanya boleh diubah oleh pentadbir lain (pengasingan tugas).</p>}

      <section className="card overflow-x-auto p-0">
        <table className="w-full border-collapse">
          <thead><tr><th className="th">Peranan</th><th className="th">Skop</th><th className="th">Sah dari</th><th className="th">Sah hingga</th>{canManage && <th className="th"><span className="sr-only">Tindakan</span></th>}</tr></thead>
          <tbody>
            {(grants ?? []).length === 0 && <tr><td className="td text-quiet" colSpan={5}>Tiada peranan — pengguna ini tidak boleh mengakses apa-apa modul.</td></tr>}
            {((grants ?? []) as unknown as Array<{ id: string; scope_type: string; scope_id: string | null; valid_from: string; valid_to: string | null; roles: { code: string; name: string } }>).map((g) => (
              <tr key={g.id}>
                <td className="td font-semibold">{g.roles.name}</td>
                <td className="td">{SCOPE_LABEL[g.scope_type]}{scopeName(g.scope_type, g.scope_id) ? ` · ${scopeName(g.scope_type, g.scope_id)}` : ''}</td>
                <td className="td">{g.valid_from}</td>
                <td className="td">{g.valid_to ?? '—'}</td>
                {canManage && (
                  <td className="td text-right">
                    <form action={revokeRole.bind(null, id, g.id)}><button className="btn text-[#9f2318]" type="submit">Tarik balik</button></form>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {canManage && (
        <RoleForms
          userId={id}
          userType={u.user_type as 'STAFF' | 'AGENT' | 'DISTRIBUTOR'}
          isActive={u.is_active}
          roles={roles ?? []}
          departments={depts ?? []}
          warehouses={whs ?? []}
        />
      )}
    </>
  );
}
