import { requireUser } from '@pillar/core/auth';
import { db, getAll } from '@/lib/db';
import Overview from '@/components/Overview';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const user = await requireUser(db);
  return <Overview data={await getAll(user.id)} />;
}
