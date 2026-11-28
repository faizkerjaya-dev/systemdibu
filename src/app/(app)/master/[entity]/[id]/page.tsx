import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requirePagePermission } from '@/server/session';
import { getRecord, refOptions, recordHistory } from '@/server/masters';
import { getEntity } from '@/lib/pure/entities.ts';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { MasterForm } from '@/components/master/master-form';
import { DeleteForm } from '@/components/master/delete-form';
import { displayValue } from '@/components/master/format';
import { updateAction, deleteAction } from '../actions';

type Props = { params: Promise<{ entity: string; id: string }>; searchParams: Promise<{ edit?: string; saved?: string }> };

const ACTION_LABEL: Record<string, string> = {
  INSERT: 'Dicipta', UPDATE: 'Dikemas kini', SOFT_DELETE: 'Dipadam', RESTORE: 'Dipulihkan', DELETE: 'Dipadam kekal',
};

/** Butiran rekod + sunting + padam/pulih + sejarah aktiviti (daripada audit log). */
export default async function RecordDetail({ params, searchParams }: Props) {
  const { entity, id } = await params;
  const { edit, saved } = await searchParams;
  const def = getEntity(entity);
  if (!def || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const s = await requirePagePermission(`${def.permission}.view`);
  const row = await getRecord(def, id);
  if (!row) notFound();

  const canEdit = s.perms.has(`${def.permission}.edit`) && !row.deleted_at;
  const canDelete = def.softDelete && s.perms.has(`${def.permission}.delete`);
  const title = String(row[def.labelField] ?? row[def.codeField ?? 'id']);
  const history = s.perms.has('audit.view') ? await recordHistory(def, id) : [];
  const base = `/master/${def.key}`;

  return (
    <>
      <PageHeader
        title={title}
        subtitle={def.codeField && def.codeField !== def.labelField ? String(row[def.codeField]) : undefined}
        crumbs={[{ label: def.group }, { label: def.title, href: base }, { label: title }]}
        actions={<>
          {canEdit && edit !== '1' && <Link className="btn btn-primary" href={`${base}/${id}?edit=1`}>Sunting</Link>}
          {canDelete && <DeleteForm action={deleteAction.bind(null, def.key, id, Boolean(row.deleted_at))} restore={Boolean(row.deleted_at)} label={title} />}
        </>}
      />
      {saved === '1' && <p role="status" className="rounded-lg bg-[#e4f3ea] px-3 py-2 text-sm text-[#1b6b3c]">Disimpan.</p>}
      {Boolean(row.deleted_at) && <p className="rounded-lg bg-[#fbe6e4] px-3 py-2 text-sm text-[#9f2318]">Rekod ini telah dipadam dan tidak muncul dalam senarai biasa.</p>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {edit === '1' && canEdit ? (
          <MasterForm
            def={def}
            mode="update"
            action={updateAction.bind(null, def.key, id)}
            initial={row}
            refs={await refOptions(def)}
            canApprove={s.perms.has(`${def.permission}.approve`)}
            cancelHref={`${base}/${id}`}
          />
        ) : (
          <section className="card">
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {def.fields.map((f) => (
                <div key={f.name}>
                  <dt className="text-xs font-semibold text-quiet">{f.label}</dt>
                  <dd className="mt-0.5 text-sm">
                    {f.kind === 'enum' && f.name.endsWith('status')
                      ? <StatusBadge value={String(row[f.name])} label={displayValue(f, row)} />
                      : displayValue(f, row) || '—'}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        <section className="card" aria-label="Sejarah aktiviti">
          <h2 className="mb-3 font-display text-lg font-semibold">Sejarah aktiviti</h2>
          {history.length === 0 ? (
            <p className="text-sm text-quiet">{s.perms.has('audit.view') ? 'Tiada aktiviti direkod.' : 'Anda tiada akses kepada audit log.'}</p>
          ) : (
            <ol className="flex flex-col gap-3 text-sm">
              {history.map((h) => {
                const changed = h.action === 'UPDATE' && h.before && h.after
                  ? Object.keys(h.after).filter((k) => !['updated_at', 'updated_by'].includes(k) && JSON.stringify(h.after![k]) !== JSON.stringify(h.before![k]))
                  : [];
                return (
                  <li key={h.id} className="border-l-2 border-line pl-3">
                    <p className="font-semibold">{ACTION_LABEL[h.action] ?? h.action}</p>
                    <time className="text-xs text-quiet" dateTime={h.occurred_at}>{new Date(h.occurred_at).toLocaleString('ms-MY')}</time>
                    {changed.length > 0 && <p className="text-xs text-quiet">Medan: {changed.join(', ')}</p>}
                    {h.reason && <p className="text-xs">Sebab: {h.reason}</p>}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}
