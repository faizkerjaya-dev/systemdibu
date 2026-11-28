import { notFound } from 'next/navigation';
import { requirePagePermission } from '@/server/session';
import { refOptions } from '@/server/masters';
import { getEntity } from '@/lib/pure/entities.ts';
import { PageHeader } from '@/components/ui/page-header';
import { MasterForm } from '@/components/master/master-form';
import { createAction } from '../actions';

export default async function NewRecord({ params }: { params: Promise<{ entity: string }> }) {
  const def = getEntity((await params).entity);
  if (!def) notFound();
  const s = await requirePagePermission(`${def.permission}.create`);
  const refs = await refOptions(def);
  return (
    <>
      <PageHeader title={`Tambah ${def.singular}`} crumbs={[{ label: def.group }, { label: def.title, href: `/master/${def.key}` }, { label: 'Baharu' }]} />
      <MasterForm
        def={def}
        mode="create"
        action={createAction.bind(null, def.key)}
        initial={{}}
        refs={refs}
        canApprove={s.perms.has(`${def.permission}.approve`)}
        cancelHref={`/master/${def.key}`}
      />
    </>
  );
}
