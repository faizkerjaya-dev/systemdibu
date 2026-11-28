'use server';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';

export interface LoginState { error?: string }

/** Laluan selamat selepas log masuk: hanya laluan dalaman bermula dengan "/" */
function safeNext(next: FormDataEntryValue | null): string {
  const s = typeof next === 'string' ? next : '';
  return s.startsWith('/') && !s.startsWith('//') ? s : '/';
}

export async function signIn(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  if (!email || !password) return { error: 'E-mel dan kata laluan wajib diisi' };

  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithPassword({ email, password });
  // Mesej umum: jangan dedahkan sama ada e-mel wujud
  if (error) return { error: 'E-mel atau kata laluan tidak sah' };

  const { data: active } = await sb.rpc('record_login');
  void active;
  redirect(safeNext(form.get('next')));
}

export async function signOut(): Promise<void> {
  const sb = await supabaseServer();
  await sb.auth.signOut();
  redirect('/login');
}
