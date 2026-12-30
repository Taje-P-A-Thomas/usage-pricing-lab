import LoginPage from '@pillar/core/login';
import { redirect } from 'next/navigation';
import { getUserSafe } from '@pillar/core/auth';
import { db } from '@/lib/db';
import { APP } from '@/lib/app';
import { login, signup, demo } from '../actions';
export const dynamic = 'force-dynamic';
/** @param {Pick<import('@pillar/core/meta').PageProps, 'searchParams'>} props */
export default async function Page({ searchParams }) {
  const sp = await searchParams;
  const { user, dbError } = await getUserSafe(db);
  if (user && !user.is_demo) redirect('/');
  /** @type {{ tone: 'ok' | 'warn', text: string } | null} */
  const notice = dbError
    ? { tone: 'warn', text: dbError }
    : sp?.deleted
      ? { tone: 'ok', text: 'Your account and everything in it have been deleted.' }
      : null;
  return (
    <LoginPage
      app={APP}
      features={APP.features}
      initialMode={sp?.mode === 'signup' ? 'signup' : 'login'}
      actions={{ login, signup, demo }}
      notice={notice}
    />
  );
}
