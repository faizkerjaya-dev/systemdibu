'use client';
import { useActionState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { signIn, type LoginState } from './actions';

function LoginForm() {
  const next = useSearchParams().get('next') ?? '/';
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="email" className="field-label">E-mel</label>
        <input id="email" name="email" type="email" autoComplete="username" required className="input" />
      </div>
      <div>
        <label htmlFor="password" className="field-label">Kata laluan</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className="input" />
      </div>
      {state.error && <p role="alert" className="rounded-lg bg-[#fbe6e4] px-3 py-2 text-sm text-[#9f2318]">{state.error}</p>}
      <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? 'Sedang log masuk…' : 'Log masuk'}</button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent font-display font-bold text-white" aria-hidden="true">E</div>
          <h1 className="font-display text-xl font-semibold">ERP Bersepadu</h1>
        </div>
        <Suspense><LoginForm /></Suspense>
        <p className="mt-6 text-xs text-quiet">Akaun dicipta oleh pentadbir sistem. Hubungi pentadbir jika anda tidak dapat log masuk.</p>
      </div>
    </main>
  );
}
