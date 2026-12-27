import { handler, int, str, num, fail } from '@pillar/core/route';
import { db, plain } from '@/lib/db';
import { planFields } from '@/lib/fields';
export const dynamic = 'force-dynamic';
export const POST = handler(db, async ({ user, body }) => {
  const mid = int(body.model_id);
  if (!(await db.one('SELECT id FROM ue_models WHERE id = $1 AND user_id = $2', [mid, user.id])))
    throw fail(404, 'Price list not found.');
  const { n } = await db.one('SELECT count(*)::int AS n FROM ue_plans WHERE model_id = $1', [mid]);
  if (n >= 8) throw fail(400, 'A price list can have up to 8 plans.');
  const p = planFields(body);
  return {
    plan: plain(
      await db.one(
        'INSERT INTO ue_plans (user_id, model_id, name, base_fee, included, overage, unit_cost, ' +
          'serve_cost, mix, churn, typical_units, position, cac) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ' +
          'RETURNING *',
        [
          user.id,
          mid,
          p.name,
          p.base_fee,
          p.included,
          p.overage,
          p.unit_cost,
          p.serve_cost,
          p.mix,
          p.churn,
          p.typical_units,
          n,
          p.cac,
        ],
      ),
    ),
  };
});
