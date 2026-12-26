import { handler, int, str, num, fail } from '@pillar/core/route';
import { db, plain } from '@/lib/db';
import { assumptions } from '@/lib/fields';
export const dynamic = 'force-dynamic';
const PCOLS =
  'name, base_fee, included, overage, unit_cost, serve_cost, mix, churn, typical_units, position, cac';
export const GET = handler(db, async ({ user }) => ({
  models: plain(await db.q('SELECT * FROM ue_models WHERE user_id = $1 ORDER BY id', [user.id])),
}));
export const POST = handler(db, async ({ user, body }) => {
  const name = str(body.name, 60);
  if (!name) throw fail(400, 'Name the price list.');
  const { n } = await db.one('SELECT count(*)::int AS n FROM ue_models WHERE user_id = $1', [
    user.id,
  ]);
  if (n >= 20) throw fail(400, 'You can keep up to 20 price lists.');
  return await db.tx(async (c) => {
    let src = null;
    if (body.copy_from != null) {
      src = (
        await c.query('SELECT * FROM ue_models WHERE id = $1 AND user_id = $2', [
          int(body.copy_from),
          user.id,
        ])
      ).rows[0];
      if (!src) throw fail(404, 'Price list to copy not found.');
    }
    const m = (
      await c.query(
        'INSERT INTO ue_models (user_id, name, notes, assumptions) VALUES ($1,$2,$3,$4) RETURNING *',
        [user.id, name, str(body.notes, 500), assumptions(body.assumptions, src?.assumptions)],
      )
    ).rows[0];
    if (src)
      await c.query(
        `INSERT INTO ue_plans (user_id, model_id, ${PCOLS}) SELECT user_id, $1, ${PCOLS} FROM ue_plans WHERE model_id = $2`,
        [m.id, src.id],
      );
    else
      await c.query(
        "INSERT INTO ue_plans (user_id, model_id, name, base_fee, included, overage, unit_cost, typical_units, mix) VALUES ($1,$2,'Standard',99,5000,0.02,0.006,5000,100)",
        [user.id, m.id],
      );
    return {
      model: plain(m),
      plans: plain(
        (await c.query('SELECT * FROM ue_plans WHERE model_id = $1 ORDER BY position, id', [m.id]))
          .rows,
      ),
    };
  });
});
