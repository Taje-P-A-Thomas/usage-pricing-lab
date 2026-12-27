import { AppShell } from '@pillar/core/ui';
import { requireUser } from '@pillar/core/auth';
import { db } from '@/lib/db';
import { APP } from '@/lib/app';
import { logout, resetDemo } from '../actions';
export const dynamic = 'force-dynamic';
/** @param {import('@pillar/core/meta').LayoutProps} props */
export default async function Layout({ children }) {
  const user = await requireUser(db);
  return (
    <AppShell app={APP} user={user} nav={APP.nav} logout={logout} resetDemo={resetDemo}>
      {children}
    </AppShell>
  );
}
