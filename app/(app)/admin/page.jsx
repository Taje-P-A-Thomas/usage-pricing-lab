import { AdminView } from '@pillar/core/admin-view';
import { adminData } from '@pillar/core/admin';
import { requireUser } from '@pillar/core/auth';
import { db } from '@/lib/db';
import { APP } from '@/lib/app';
import { setRole } from '../../actions';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Owner view' };
/** @param {Pick<import('@pillar/core/meta').PageProps, 'searchParams'>} props */
export default async function Page({ searchParams }) {
  const user = await requireUser(db);
  const page = Number((await searchParams)?.page) || 1;
  const data = await adminData(db, user, { page });
  return <AdminView app={APP} user={user} data={data} setRole={setRole} />;
}
