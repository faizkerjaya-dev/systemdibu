import { requirePagePermission } from '@/server/session';
import { supabaseServer } from '@/lib/supabase/server';
import { PageHeader } from '@/components/ui/page-header';
import { SETTINGS, settingToText } from '@/lib/pure/settings.ts';
import { SettingRow } from './setting-row';

export const metadata = { title: 'Tetapan' };

export default async function SettingsPage() {
  const s = await requirePagePermission('settings.view');
  const sb = await supabaseServer();
  const [{ data: rows }, { data: seqs }] = await Promise.all([
    sb.from('system_settings').select('key, value, description, updated_at'),
    sb.from('number_sequences').select('doc_type, pattern, next_value, reset_policy').order('doc_type'),
  ]);
  const byKey = new Map((rows ?? []).map((r) => [r.key, r]));
  const groups = [...new Set(SETTINGS.map((d) => d.group))];
  const canManage = s.perms.has('settings.manage');

  return (
    <>
      <PageHeader title="Tetapan" subtitle="Nilai lalai ialah placeholder yang perlu disahkan oleh pengurusan. Setiap perubahan diaudit." crumbs={[{ label: 'Sistem' }, { label: 'Tetapan' }]} />
      {groups.map((g) => (
        <section key={g} className="card">
          <h2 className="mb-3 font-display text-lg font-semibold">{g}</h2>
          <div className="divide-y divide-line">
            {SETTINGS.filter((d) => d.group === g).map((d) => (
              <SettingRow key={d.key} settingKey={d.key} label={d.label} kind={d.kind}
                text={settingToText(d, byKey.get(d.key)?.value)} description={byKey.get(d.key)?.description ?? ''} canManage={canManage} />
            ))}
          </div>
        </section>
      ))}
      <section className="card overflow-x-auto">
        <h2 className="mb-3 font-display text-lg font-semibold">Penomboran dokumen</h2>
        <table className="w-full border-collapse">
          <thead><tr><th className="th">Dokumen</th><th className="th">Corak</th><th className="th">Nombor seterusnya</th><th className="th">Set semula</th></tr></thead>
          <tbody>
            {(seqs ?? []).map((q) => (
              <tr key={q.doc_type}><td className="td font-mono">{q.doc_type}</td><td className="td font-mono">{q.pattern}</td><td className="td">{q.next_value}</td><td className="td">{q.reset_policy}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-quiet">Token: {'{YYYY} {YY} {MM} {DD} {SEQ:n}'}. Nombor dijana secara atomik; tiada dua dokumen menerima nombor yang sama.</p>
      </section>
    </>
  );
}
