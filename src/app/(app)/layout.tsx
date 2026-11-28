import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireSession } from '@/server/session';
import { visibleNav } from '@/lib/pure/nav.ts';
import { signOut } from '@/app/login/actions';

/** Susun atur staf: menu sisi (ikut kebenaran) + bar atas. Ejen/distributor ke /portal. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  if (s.user.user_type !== 'STAFF') redirect('/portal');
  const nav = visibleNav(s.perms);

  return (
    <div className="flex min-h-screen flex-wrap">
      <nav aria-label="Navigasi utama" className="flex w-full flex-col gap-1 bg-ink px-3 py-5 text-sm md:w-60 md:shrink-0">
        <Link href="/" className="mb-4 flex items-center gap-2 px-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent font-display font-bold text-white" aria-hidden="true">E</span>
          <span className="font-display text-base font-semibold text-white">ERP Bersepadu</span>
        </Link>
        {nav.map((g) => (
          <div key={g.label} className="mb-2">
            <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#8fa3c2]">{g.label}</p>
            {g.items.map((i) => (
              <Link key={i.href} href={i.href} className="block rounded-lg px-3 py-2 text-[#c5cedd] hover:bg-[#24345a] hover:text-white">{i.label}</Link>
            ))}
          </div>
        ))}
      </nav>
      <div className="flex min-w-0 flex-[999_1_560px] flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-6 py-3">
          <span className="rounded-full bg-[#fceedf] px-2.5 py-0.5 text-xs font-semibold text-[#8f4210]">Fasa 1</span>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-sm font-semibold">{s.user.display_name}</p>
              <p className="text-xs text-quiet">{s.user.email}</p>
            </div>
            <form action={signOut}><button className="btn" type="submit">Log keluar</button></form>
          </div>
        </header>
        <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-6 py-7">{children}</main>
      </div>
    </div>
  );
}
