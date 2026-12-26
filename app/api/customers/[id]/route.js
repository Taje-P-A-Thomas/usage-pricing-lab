import { handler, int, str, num, fail } from '@pillar/core/route';
import { db, plain } from '@/lib/db';
import { customerFields, CUST_COLS } from '@/lib/customer';
export const dynamic = 'force-dynamic';
export const PATCH = handler(db, async ({ user, params, body }) => {
  const id = int(params.id);
  const cur = await db.one(`SELECT ${CUST_COLS} FROM ue_customers WHERE id = $1 AND user_id = $2`, [
    id,
    user.id,
  ]);
  if (!cur) throw fail(404, 'Customer not found.');
  const c = await customerFields(db, user.id, body, cur);
  return {
    customer: plain(
      await db.one(
        `UPDATE ue_customers SET name=$1, segment=$2, plan_id=$3, start_month=$4, cac=$5, churned_on=$6 WHERE id=$7 RETURNING ${CUST_COLS}`,
        [c.name, c.segment, c.plan_id, c.start_month, c.cac, c.churned_on, id],
      ),
    ),
  };
});
export const DELETE = handler(db, async ({ user, params }) => {
  const r = await db.q('DELETE FROM ue_customers WHERE id = $1 AND user_id = $2 RETURNING id', [
    int(params.id),
    user.id,
  ]);
  if (!r.length) throw fail(404, 'Customer not found.');
  return { ok: true };
});
