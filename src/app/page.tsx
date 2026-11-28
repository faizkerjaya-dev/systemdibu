import { redirect } from 'next/navigation';
import { getSession } from '@/server/session';
import { homePath } from '@/lib/pure/nav.ts';

export default async function Home() {
  const s = await getSession();
  if (!s) redirect('/login');
  redirect(homePath(s.perms, s.user.user_type));
}
