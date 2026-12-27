import LoginPage from '@pillar/core/login';
import { redirect } from 'next/navigation';
import { getUser } from '@pillar/core/auth';
import { db } from '@/lib/db';
import { APP } from '@/lib/app';
import { login, signup, demo } from '../actions';
export const dynamic = 'force-dynamic';
/** @param {Pick<import('@pillar/core/meta').PageProps, 'searchParams'>} props */
export default async function Page({ searchParams }) {
  const sp = await searchParams;
  const u = await getUser(db);
  if (u && !u.is_demo) redirect('/');
  return (
    <LoginPage
      app={APP}
      features={APP.features}
      initialMode={sp?.mode === 'signup' ? 'signup' : 'login'}
      actions={{ login, signup, demo }}
    />
  );
}
