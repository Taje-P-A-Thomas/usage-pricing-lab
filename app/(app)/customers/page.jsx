import { requireUser } from '@pillar/core/auth';
import { db, getAll } from '@/lib/db';
import Customers from '@/components/Customers';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const user = await requireUser(db);
  return <Customers data={await getAll(user.id)} />;
}
