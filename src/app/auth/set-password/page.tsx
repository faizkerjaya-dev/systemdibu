import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';

async function setPassword(form: FormData) {
  'use server';
  const password = String(form.get('password') ?? '');
  const confirm = String(form.get('confirm') ?? '');
  if (password.length < 10 || password !== confirm) redirect('/auth/set-password?error=1');
  const sb = await supabaseServer();
  const { error } = await sb.auth.updateUser({ password });
  if (error) redirect('/auth/set-password?error=1');
  redirect('/');
}

export default async function SetPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <form action={setPassword} className="card flex w-full max-w-sm flex-col gap-4">
        <h1 className="font-display text-xl font-semibold">Tetapkan kata laluan</h1>
        <div>
          <label htmlFor="password" className="field-label">Kata laluan baharu (min. 10 aksara)</label>
          <input id="password" name="password" type="password" minLength={10} required className="input" autoComplete="new-password" />
        </div>
        <div>
          <label htmlFor="confirm" className="field-label">Sahkan kata laluan</label>
          <input id="confirm" name="confirm" type="password" minLength={10} required className="input" autoComplete="new-password" />
        </div>
        {error && <p role="alert" className="text-sm text-[#9f2318]">Kata laluan tidak sepadan atau terlalu pendek.</p>}
        <button className="btn btn-primary" type="submit">Simpan</button>
      </form>
    </main>
  );
}
