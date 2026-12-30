import { AccountView } from '@pillar/core/account-view';
import { accountData } from '@pillar/core/account';
import { requireUser } from '@pillar/core/auth';
import { db } from '@/lib/db';
import { rename, signOutOthers, deleteAccount } from '../../actions';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your account' };
export default async function Page() {
  const user = await requireUser(db);
  const data = await accountData(db, user);
  return <AccountView user={user} data={data} actions={{ rename, signOutOthers, deleteAccount }} />;
}
