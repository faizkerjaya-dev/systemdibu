import { redirect } from 'next/navigation';
import { requireSession } from '@/server/session';
import { supabaseServer } from '@/lib/supabase/server';
import { signOut } from '@/app/login/actions';

export const metadata = { title: 'Portal' };

/**
 * Portal ejen / distributor (Fasa 1: profil akaun & katalog).
 * Order, invois dan baki tertunggak ditambah dalam Fasa 3.
 * RLS memastikan hanya akaun sendiri dan katalog barang siap aktif kelihatan.
 */
export default async function Portal() {
  const s = await requireSession();
  if (s.user.user_type === 'STAFF') redirect('/');
  const sb = await supabaseServer();
  const account = s.user.user_type === 'AGENT'
    ? (await sb.from('agents').select('agent_code, name, pricing_tier, credit_limit, payment_terms_days, status').maybeSingle()).data
    : (await sb.from('distributors').select('distributor_code, company_name, credit_limit, payment_terms_days, status').maybeSingle()).data;
  const { data: catalogue } = await sb.from('items').select('item_code, name, shelf_life_days, storage_condition').order('name');
  const a = account as Record<string, string | number> | null;

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between bg-ink px-5 py-4 text-white">
        <div>
          <p className="text-xs text-[#b7c3d6]">{s.user.user_type === 'AGENT' ? 'Portal Ejen' : 'Portal Distributor'}</p>
          <p className="font-display text-lg font-semibold">{s.user.display_name}</p>
        </div>
        <form action={signOut}><button className="rounded-lg border border-[#3a4a6e] px-3 py-2 text-sm">Log keluar</button></form>
      </header>
      <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
        {a && (
          <section className="card grid grid-cols-2 gap-3 text-sm">
            <div><p className="text-xs text-quiet">Kod akaun</p><p className="font-semibold">{a.agent_code ?? a.distributor_code}</p></div>
            <div><p className="text-xs text-quiet">Status</p><p className="font-semibold">{a.status}</p></div>
            <div><p className="text-xs text-quiet">Had kredit</p><p className="font-semibold">RM {Number(a.credit_limit).toLocaleString('ms-MY', { minimumFractionDigits: 2 })}</p></div>
            <div><p className="text-xs text-quiet">Terma bayaran</p><p className="font-semibold">{a.payment_terms_days} hari</p></div>
          </section>
        )}
        <section className="card">
          <h1 className="mb-3 font-display text-lg font-semibold">Katalog produk</h1>
          <ul className="divide-y divide-line">
            {(catalogue ?? []).map((i) => (
              <li key={i.item_code} className="py-3">
                <p className="font-semibold">{i.name}</p>
                <p className="text-xs text-quiet">{i.item_code}{i.shelf_life_days ? ` · hayat ${i.shelf_life_days} hari` : ''}{i.storage_condition ? ` · ${i.storage_condition}` : ''}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-quiet">Harga, stok dan pesanan tersedia selepas Fasa 3.</p>
        </section>
      </main>
    </div>
  );
}
