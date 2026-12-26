import { handler, int, str, num, fail } from '@pillar/core/route';
import { db, plain } from '@/lib/db';
import { customerFields, CUST_COLS } from '@/lib/customer';
export const dynamic = 'force-dynamic';
export const GET = handler(db, async ({ user }) => ({
  customers: plain(
    await db.q(`SELECT ${CUST_COLS} FROM ue_customers WHERE user_id = $1 ORDER BY name`, [user.id]),
  ),
}));
export const POST = handler(db, async ({ user, body }) => {
  const { n } = await db.one('SELECT count(*)::int AS n FROM ue_customers WHERE user_id = $1', [
    user.id,
  ]);
  if (n >= 1000) throw fail(400, 'You can keep up to 1,000 customers.');
  const c = await customerFields(db, user.id, body);
  return {
    customer: plain(
      await db.one(
        `INSERT INTO ue_customers (user_id, name, segment, plan_id, start_month, cac, churned_on) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING ${CUST_COLS}`,
        [user.id, c.name, c.segment, c.plan_id, c.start_month, c.cac, c.churned_on],
      ),
    ),
  };
});
