import Link from 'next/link';
import { requirePagePermission } from '@/server/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui/page-header';
import { ENTITIES, type EntityKey } from '@/lib/pure/entities.ts';

export const metadata = { title: 'Dashboard' };

const CARDS: EntityKey[] = ['items', 'employees', 'suppliers', 'agents', 'distributors', 'customers', 'warehouses', 'departments'];

/**
 * Dashboard Fasa 1: ringkasan data induk dan aktiviti terkini.
 * Dashboard pengurusan penuh (jualan, pengeluaran, stok, KPI) dibina dalam Fasa 6.
 */
export default async function Dashboard() {
  const s = await requirePagePermission('dashboard.view');
  const sb = await supabaseServer();
  const visible = CARDS.filter((k) => s.perms.has(`${ENTITIES[k].permission}.view`));
  const counts = await Promise.all(visible.map(async (k) => {
    const def = ENTITIES[k];
    let q = sb.from(def.table).select('id', { count: 'exact', head: true });
    if (def.softDelete) q = q.is('deleted_at', null);
    const { count } = await q;
    return { key: k, title: def.title, count: count ?? 0 };
  }));
  const activity = s.perms.has('audit.view')
    ? (await sb.from('audit_logs').select('id, occurred_at, action, entity_type').order('occurred_at', { ascending: false }).limit(10)).data ?? []
    : [];

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Fasa 1: ringkasan data induk. Dashboard operasi penuh tersedia dalam Fasa 6." />
      <section aria-label="Ringkasan data induk" className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        {counts.map((c) => (
          <Link key={c.key} href={`/master/${c.key}`} className="card hover:border-accent">
            <p className="text-xs font-semibold text-quiet">{c.title}</p>
            <p className="mt-1 font-display text-3xl font-semibold">{c.count.toLocaleString('ms-MY')}</p>
          </Link>
        ))}
      </section>
      {activity.length > 0 && (
        <section className="card">
          <h2 className="mb-3 font-display text-lg font-semibold">Aktiviti terkini</h2>
          <ul className="divide-y divide-line text-sm">
            {activity.map((a) => (
              <li key={a.id} className="flex justify-between gap-4 py-2">
                <span>{a.action} · {a.entity_type}</span>
                <time className="text-quiet" dateTime={a.occurred_at}>{new Date(a.occurred_at).toLocaleString('ms-MY')}</time>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
