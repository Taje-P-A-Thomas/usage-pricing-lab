import { requireUser } from '@pillar/core/auth';
import { db, getAll } from '@/lib/db';
import Pricing from '@/components/Pricing';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const user = await requireUser(db);
  return <Pricing data={await getAll(user.id)} />;
}
