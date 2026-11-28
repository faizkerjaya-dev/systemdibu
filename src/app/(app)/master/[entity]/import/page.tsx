import { notFound } from 'next/navigation';
import { requirePagePermission } from '@/server/session';
import { getEntity } from '@/lib/pure/entities.ts';
import { PageHeader } from '@/components/ui/page-header';
import { ImportForm } from '@/components/master/import-form';
import { importAction } from '../actions';

export default async function ImportPage({ params }: { params: Promise<{ entity: string }> }) {
  const def = getEntity((await params).entity);
  if (!def) notFound();
  await requirePagePermission(`${def.permission}.import`);
  return (
    <>
      <PageHeader
        title={`Import ${def.title}`}
        subtitle="Langkah 1: semak fail (tiada data ditulis). Langkah 2: import baris yang sah."
        crumbs={[{ label: def.group }, { label: def.title, href: `/master/${def.key}` }, { label: 'Import' }]}
        actions={<a className="btn" href={`/master/${def.key}/export?template=1`}>Muat turun templat CSV</a>}
      />
      <section className="card text-sm">
        <p className="font-semibold">Lajur yang diterima</p>
        <p className="mt-1 text-quiet">Pengepala boleh menggunakan nama medan atau labelnya. Rujukan (cth. jabatan, unit) diisi dengan kod atau nama, bukan id.</p>
        <ul className="mt-3 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
          {def.fields.map((f) => (
            <li key={f.name}><code>{f.name}</code> · {f.label}{f.required && !(def.numberSequence && f.name === def.codeField) ? ' (wajib)' : ''}</li>
          ))}
        </ul>
      </section>
      <ImportForm action={importAction.bind(null, def.key)} />
    </>
  );
}
