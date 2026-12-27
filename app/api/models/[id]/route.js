import { handler, int, str, num, fail } from '@pillar/core/route';
import { db, plain } from '@/lib/db';
import { assumptions } from '@/lib/fields';
import { cheapest } from '@/lib/pricing';
export const dynamic = 'force-dynamic';
export const PATCH = handler(db, async ({ user, params, body }) => {
  const id = int(params.id);
  return await db.tx(async (c) => {
    const cur = (
      await c.query('SELECT * FROM ue_models WHERE id = $1 AND user_id = $2', [id, user.id])
    ).rows[0];
    if (!cur) throw fail(404, 'Price list not found.');
    const name = body.name !== undefined ? str(body.name, 60) : cur.name;
    if (!name) throw fail(400, 'Name the price list.');
    const a = body.assumptions ? assumptions(body.assumptions, cur.assumptions) : cur.assumptions;
    let moved = 0;
    if (body.is_live === true && !cur.is_live) {
      // Move every customer onto the cheapest plan in this list for their latest usage.
      const plans = (await c.query('SELECT * FROM ue_plans WHERE model_id = $1', [id])).rows.map(
        (p) => ({
          ...p,
          base_fee: +p.base_fee,
          included: +p.included,
          overage: +p.overage,
          unit_cost: +p.unit_cost,
          serve_cost: +p.serve_cost,
        }),
      );
      if (!plans.length) throw fail(400, 'Add at least one plan before making this list live.');
      const cust = (
        await c.query(
          `SELECT c.id, (SELECT units FROM ue_usage u WHERE u.customer_id = c.id ORDER BY month DESC LIMIT 1) AS units FROM ue_customers c WHERE c.user_id = $1`,
          [user.id],
        )
      ).rows;
      for (const x of cust) {
        await c.query('UPDATE ue_customers SET plan_id = $1 WHERE id = $2', [
          // A price list always has at least one plan here.
          /** @type {{ p: { id: number } }} */ (cheapest(plans, +x.units || 0)).p.id,
          x.id,
        ]);
        moved++;
      }
      await c.query('UPDATE ue_models SET is_live = FALSE WHERE user_id = $1', [user.id]);
    }
    const m = (
      await c.query(
        'UPDATE ue_models SET name=$1, notes=$2, assumptions=$3, is_live = is_live OR $4 WHERE id=$5 RETURNING *',
        [
          name,
          body.notes !== undefined ? str(body.notes, 500) : cur.notes,
          a,
          body.is_live === true,
          id,
        ],
      )
    ).rows[0];
    return { model: plain(m), moved };
  });
});
export const DELETE = handler(db, async ({ user, params }) => {
  const m = await db.one('SELECT * FROM ue_models WHERE id = $1 AND user_id = $2', [
    int(params.id),
    user.id,
  ]);
  if (!m) throw fail(404, 'Price list not found.');
  if (m.is_live) throw fail(409, 'This is the live price list. Make another one live first.');
  await db.q('DELETE FROM ue_models WHERE id = $1', [m.id]);
  return { ok: true };
});
