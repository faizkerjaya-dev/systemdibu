import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requirePagePermission } from '@/server/session';
import { listRecords } from '@/server/masters';
import { getEntity } from '@/lib/pure/entities.ts';
import { parseListQuery, toSearchParams } from '@/lib/pure/list-query.ts';
import { PageHeader, EmptyState } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { displayValue } from '@/components/master/format';

type Props = { params: Promise<{ entity: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props) {
  return { title: getEntity((await params).entity)?.title ?? 'Data induk' };
}

/** Senarai generik data induk: carian, penapis, susunan & paginasi di pelayan. */
export default async function MasterList({ params, searchParams }: Props) {
  const def = getEntity((await params).entity);
  if (!def) notFound();
  const s = await requirePagePermission(`${def.permission}.view`);
  const q = parseListQuery(def, await searchParams);
  const { rows, total } = await listRecords(def, q);
  const cols = def.fields.filter((f) => f.list);
  const pages = Math.max(1, Math.ceil(total / q.pageSize));
  const base = `/master/${def.key}`;
  const filterable = def.fields.filter((f) => f.kind === 'enum' && f.list);

  return (
    <>
      <PageHeader
        title={def.title}
        subtitle={`${total.toLocaleString('ms-MY')} rekod`}
        crumbs={[{ label: def.group }, { label: def.title }]}
        actions={<>
          {s.perms.has(`${def.permission}.export`) && <a className="btn" href={`${base}/export?${toSearchParams(q)}`}>Eksport CSV</a>}
          {s.perms.has(`${def.permission}.import`) && <Link className="btn" href={`${base}/import`}>Import CSV</Link>}
          {s.perms.has(`${def.permission}.create`) && <Link className="btn btn-primary" href={`${base}/new`}>Tambah {def.singular}</Link>}
        </>}
      />

      <form className="card flex flex-wrap items-end gap-3" role="search">
        <div className="min-w-56 flex-1">
          <label htmlFor="q" className="field-label">Carian</label>
          <input id="q" name="q" defaultValue={q.q} className="input" placeholder={`Cari ${def.searchFields.join(', ')}`} />
        </div>
        {filterable.map((f) => (
          <div key={f.name}>
            <label htmlFor={`f.${f.name}`} className="field-label">{f.label}</label>
            <select id={`f.${f.name}`} name={`f.${f.name}`} defaultValue={q.filters[f.name] ?? ''} className="input">
              <option value="">Semua</option>
              {f.options!.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
        ))}
        {def.softDelete && s.perms.has(`${def.permission}.delete`) && (
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input type="checkbox" name="deleted" value="1" defaultChecked={q.showDeleted} /> Papar yang dipadam
          </label>
        )}
        <button className="btn" type="submit">Tapis</button>
      </form>

      <section className="card overflow-x-auto p-0">
        {rows.length === 0 ? (
          <EmptyState
            title={q.q || Object.keys(q.filters).length ? 'Tiada rekod sepadan' : `Belum ada ${def.singular}`}
            body={q.q ? 'Cuba kata carian lain atau kosongkan penapis.' : undefined}
            action={s.perms.has(`${def.permission}.create`) ? <Link className="btn btn-primary" href={`${base}/new`}>Tambah {def.singular}</Link> : undefined}
          />
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr>
                {cols.map((f) => {
                  const active = q.sort.column === f.name;
                  const next = active && q.sort.ascending ? `-${f.name}` : f.name;
                  return (
                    <th key={f.name} className="th" aria-sort={active ? (q.sort.ascending ? 'ascending' : 'descending') : 'none'}>
                      {f.kind === 'ref' ? f.label : <Link href={`${base}?${toSearchParams(q, { sort: next, page: 1 })}`}>{f.label}{active ? (q.sort.ascending ? ' ↑' : ' ↓') : ''}</Link>}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={String(r.id)} className={r.deleted_at ? 'opacity-50' : 'hover:bg-canvas'}>
                  {cols.map((f, i) => (
                    <td key={f.name} className="td">
                      {f.kind === 'enum' && (f.name === 'status' || f.name.endsWith('_status'))
                        ? <StatusBadge value={String(r[f.name])} label={displayValue(f, r)} />
                        : i === 0
                          ? <Link className="font-semibold text-accent hover:underline" href={`${base}/${r.id}`}>{displayValue(f, r) || '—'}</Link>
                          : displayValue(f, r)}
                      {i === 0 && Boolean(r.deleted_at) && <span className="ml-2"><StatusBadge label="Dipadam" tone="bad" /></span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {pages > 1 && (
        <nav aria-label="Paginasi" className="flex items-center justify-between text-sm">
          <span className="text-quiet">Halaman {q.page} daripada {pages}</span>
          <div className="flex gap-2">
            {q.page > 1 && <Link className="btn" href={`${base}?${toSearchParams(q, { page: q.page - 1 })}`}>Sebelum</Link>}
            {q.page < pages && <Link className="btn" href={`${base}?${toSearchParams(q, { page: q.page + 1 })}`}>Seterusnya</Link>}
          </div>
        </nav>
      )}
    </>
  );
}
