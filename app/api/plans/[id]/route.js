import { handler, int, str, num, fail } from '@pillar/core/route';
import { db, plain } from '@/lib/db';
import { planFields } from '@/lib/fields';
export const dynamic = 'force-dynamic';
export const PATCH = handler(db, async ({ user, params, body }) => {
  const id = int(params.id);
  const cur = await db.one('SELECT * FROM ue_plans WHERE id = $1 AND user_id = $2', [id, user.id]);
  if (!cur) throw fail(404, 'Plan not found.');
  const p = planFields(body, cur);
  return {
    plan: plain(
      await db.one(
        'UPDATE ue_plans SET name=$1, base_fee=$2, included=$3, overage=$4, unit_cost=$5, serve_cost=$6, mix=$7, churn=$8, typical_units=$9, cac=$10 WHERE id=$11 RETURNING *',
        [
          p.name,
          p.base_fee,
          p.included,
          p.overage,
          p.unit_cost,
          p.serve_cost,
          p.mix,
          p.churn,
          p.typical_units,
          p.cac,
          id,
        ],
      ),
    ),
  };
});
export const DELETE = handler(db, async ({ user, params }) => {
  const id = int(params.id);
  const p = await db.one('SELECT * FROM ue_plans WHERE id = $1 AND user_id = $2', [id, user.id]);
  if (!p) throw fail(404, 'Plan not found.');
  const { n } = await db.one('SELECT count(*)::int AS n FROM ue_customers WHERE plan_id = $1', [
    id,
  ]);
  if (n)
    throw fail(409, `${n} customer${n === 1 ? ' is' : 's are'} on this plan. Move them first.`);
  const { k } = await db.one('SELECT count(*)::int AS k FROM ue_plans WHERE model_id = $1', [
    p.model_id,
  ]);
  if (k <= 1) throw fail(409, 'A price list needs at least one plan.');
  await db.q('DELETE FROM ue_plans WHERE id = $1', [id]);
  return { ok: true };
});
