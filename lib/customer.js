import { str, num, int, fail } from '@pillar/core/route';
import { month } from './fields.js';
export const CUST_COLS =
  "id, name, segment, plan_id, to_char(start_month, 'YYYY-MM') AS start_month, cac, to_char(churned_on, 'YYYY-MM') AS churned_on";
/**
 * A customer's fields from a request body, checked against the person's plans and customers.
 * @param {import('@pillar/core/db').Db} db
 * @param {number} uid
 * @param {Record<string, unknown>} b
 * @param {Partial<import('./types.js').Customer>} [cur]
 */
export async function customerFields(db, uid, b, cur = {}) {
  /** @type {Record<string, unknown>} */
  const v = { ...cur, ...b };
  const name = str(v.name, 80);
  if (!name) throw fail(400, 'Give the customer a name.');
  const dup = await db.one(
    'SELECT id FROM ue_customers WHERE user_id = $1 AND lower(name) = lower($2) AND id <> $3',
    [uid, name, cur.id || 0],
  );
  if (dup) throw fail(409, 'A customer with that name already exists.');
  let plan_id = null;
  if (v.plan_id != null && v.plan_id !== '') {
    plan_id = int(v.plan_id);
    const ok = await db.one(
      'SELECT p.id FROM ue_plans p JOIN ue_models m ON m.id = p.model_id WHERE p.id = $1 AND p.user_id = $2 AND m.is_live',
      [plan_id, uid],
    );
    if (!ok) throw fail(400, 'Pick a plan from the live price list.');
  }
  const start_month = month(v.start_month, 'Start month');
  const churned_on = v.churned_on ? month(v.churned_on, 'Churn month') : null;
  if (churned_on && churned_on < start_month)
    throw fail(400, 'Churn month is before the start month.');
  return {
    name,
    segment: str(v.segment, 30),
    plan_id,
    start_month,
    cac: Math.max(0, Math.min(1e7, num(v.cac, 0))),
    churned_on,
  };
}
