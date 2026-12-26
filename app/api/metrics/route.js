import { handler } from '@pillar/core/route';
import { db, getAll } from '@/lib/db';
import { actuals } from '@/lib/pricing';
export const dynamic = 'force-dynamic';
export const GET = handler(db, async ({ user }) => {
  const d = await getAll(user.id);
  const live = d.models.find((m) => m.is_live);
  const plans = d.plans.filter((p) => p.model_id === live?.id);
  const A = actuals(d.customers, d.usage, plans);
  const last = A.series[A.series.length - 1];
  return {
    live: live?.name,
    month: last?.m,
    mrr: last?.total ?? 0,
    base: last?.base ?? 0,
    usage: last?.overage ?? 0,
    gross_margin: last?.total ? (last.total - last.cost) / last.total : null,
    paying_customers: last?.customers ?? 0,
    nrr: A.nrr,
    grr: A.grr,
    nrr_months: A.nrrSpan,
  };
});
