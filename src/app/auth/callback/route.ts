import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

/** Pautan jemputan / set semula kata laluan daripada e-mel Supabase. */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  if (code) {
    const sb = await supabaseServer();
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL('/auth/set-password', url.origin));
  }
  return NextResponse.redirect(new URL('/login?error=link', url.origin));
}
