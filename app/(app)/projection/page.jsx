import { requireUser } from '@pillar/core/auth';
import { db, getAll } from '@/lib/db';
import Projection from '@/components/Projection';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const user = await requireUser(db);
  return <Projection data={await getAll(user.id)} />;
}
