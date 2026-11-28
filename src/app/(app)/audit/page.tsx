import Link from 'next/link';
import { requirePagePermission } from '@/server/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader, EmptyState } from '@/components/ui/page-header';

export const metadata = { title: 'Audit log' };

const ACTIONS = ['INSERT', 'UPDATE', 'SOFT_DELETE', 'RESTORE', 'DELETE', 'LOGIN', 'ASSIGN_ROLE', 'REVOKE_ROLE', 'ACTIVATE_USER', 'DEACTIVATE_USER', 'BOOTSTRAP'];
const PAGE = 50;

type Search = Promise<{ entity?: string; action?: string; from?: string; to?: string; page?: string }>;

/** Audit log: baca sahaja, ditapis ikut entiti, tindakan dan tarikh. */
export default async function AuditPage({ searchParams }: { searchParams: Search }) {
  await requirePagePermission('audit.view');
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const sb = await supabaseServer();
  let q = sb.from('audit_logs').select('id, occurred_at, user_id, action, entity_type, entity_id, before, after, reason', { count: 'exact' });
  if (sp.entity && /^[a-z_]+$/.test(sp.entity)) q = q.eq('entity_type', sp.entity);
  if (sp.action && ACTIONS.includes(sp.action)) q = q.eq('action', sp.action);
  if (sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)) q = q.gte('occurred_at', `${sp.from}T00:00:00+08:00`);
  if (sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to)) q = q.lte('occurred_at', `${sp.to}T23:59:59+08:00`);
  const { data, count } = await q.order('id', { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  const ids = [...new Set((data ?? []).map((r) => r.user_id).filter(Boolean))] as string[];
  const { data: users } = ids.length ? await sb.from('users').select('id, display_name').in('id', ids) : { data: [] };
  const name = new Map((users ?? []).map((u) => [u.id, u.display_name]));
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const qs = (p: number) => new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => v)), page: String(p) }).toString();

  return (
    <>
      <PageHeader title="Audit log" subtitle={`${(count ?? 0).toLocaleString('ms-MY')} rekod · tidak boleh diubah atau dipadam`} crumbs={[{ label: 'Sistem' }, { label: 'Audit log' }]} />
      <form className="card flex flex-wrap items-end gap-3">
        <div><label htmlFor="entity" className="field-label">Jadual</label><input id="entity" name="entity" defaultValue={sp.entity} className="input" placeholder="cth. items" /></div>
        <div>
          <label htmlFor="action" className="field-label">Tindakan</label>
          <select id="action" name="action" defaultValue={sp.action ?? ''} className="input"><option value="">Semua</option>{ACTIONS.map((a) => <option key={a}>{a}</option>)}</select>
        </div>
        <div><label htmlFor="from" className="field-label">Dari</label><input id="from" name="from" type="date" defaultValue={sp.from} className="input" /></div>
        <div><label htmlFor="to" className="field-label">Hingga</label><input id="to" name="to" type="date" defaultValue={sp.to} className="input" /></div>
        <button className="btn">Tapis</button>
      </form>
      <section className="card overflow-x-auto p-0">
        {(data ?? []).length === 0 ? <EmptyState title="Tiada rekod audit sepadan" /> : (
          <table className="w-full border-collapse">
            <thead><tr><th className="th">Masa</th><th className="th">Pengguna</th><th className="th">Tindakan</th><th className="th">Jadual</th><th className="th">Perubahan</th><th className="th">Sebab</th></tr></thead>
            <tbody>
              {(data ?? []).map((r) => {
                const changed = r.before && r.after
                  ? Object.keys(r.after).filter((k) => !['updated_at', 'updated_by'].includes(k) && JSON.stringify(r.after[k]) !== JSON.stringify(r.before[k]))
                  : [];
                return (
                  <tr key={r.id} className="align-top">
                    <td className="td">{new Date(r.occurred_at).toLocaleString('ms-MY')}</td>
                    <td className="td">{r.user_id ? name.get(r.user_id) ?? r.user_id.slice(0, 8) : 'Sistem'}</td>
                    <td className="td font-semibold">{r.action}</td>
                    <td className="td font-mono">{r.entity_type}</td>
                    <td className="td whitespace-normal text-xs">
                      {changed.map((k) => <div key={k}><code>{k}</code>: {JSON.stringify(r.before[k])} → {JSON.stringify(r.after[k])}</div>)}
                    </td>
                    <td className="td whitespace-normal">{r.reason ?? ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
      {pages > 1 && (
        <nav aria-label="Paginasi" className="flex justify-between text-sm">
          <span className="text-quiet">Halaman {page} / {pages}</span>
          <div className="flex gap-2">
            {page > 1 && <Link className="btn" href={`/audit?${qs(page - 1)}`}>Sebelum</Link>}
            {page < pages && <Link className="btn" href={`/audit?${qs(page + 1)}`}>Seterusnya</Link>}
          </div>
        </nav>
      )}
    </>
  );
}
