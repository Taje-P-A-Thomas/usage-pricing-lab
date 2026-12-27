import { str, num, fail } from '@pillar/core/route';
import { DEFAULT_ASSUMPTIONS } from './pricing.js';
/** @param {unknown} v @param {number} d @param {number} lo @param {number} hi */
const clampN = (v, d, lo, hi) => Math.min(hi, Math.max(lo, num(v, d)));
/**
 * @param {Record<string, unknown>} b
 * @param {Partial<import('./types.js').Plan>} [cur]
 */
export function planFields(b, cur = {}) {
  /** @type {Record<string, unknown>} */
  const v = { ...cur, ...b };
  const name = str(v.name, 40);
  if (!name) throw fail(400, 'Name the plan.');
  return {
    name,
    base_fee: clampN(v.base_fee, 0, 0, 1e6),
    included: clampN(v.included, 0, 0, 1e9),
    overage: clampN(v.overage, 0, 0, 1000),
    unit_cost: clampN(v.unit_cost, 0, 0, 1000),
    serve_cost: clampN(v.serve_cost, 0, 0, 1e5),
    mix: clampN(v.mix, 0, 0, 100),
    churn: clampN(v.churn, 3, 0, 100),
    typical_units: clampN(v.typical_units, 0, 0, 1e9),
    cac: clampN(v.cac, 0, 0, 1e7),
  };
}
/** @typedef {import('./pricing.js').Assumptions} Assumptions */
/** @typedef {import('./pricing.js').AssumptionKey} AssumptionKey */
/**
 * @param {Partial<Record<AssumptionKey, unknown>>} [a]
 * @param {Partial<Record<AssumptionKey, unknown>>} [cur]
 * @returns {Assumptions}
 */
export function assumptions(a = {}, cur = {}) {
  const o = /** @type {Assumptions} */ ({});
  for (const [key, d] of Object.entries(DEFAULT_ASSUMPTIONS)) {
    const k = /** @type {AssumptionKey} */ (key);
    o[k] = Math.max(0, num(a[k] ?? cur[k], d));
  }
  o.growth = Math.min(50, o.growth);
  o.expansion = Math.min(30, o.expansion);
  o.payment_pct = Math.min(20, o.payment_pct);
  o.months = Math.round(Math.min(60, Math.max(6, o.months)));
  return o;
}
/** @param {unknown} v @param {string} [label] @returns {string} the month's first day */
export const month = (v, label = 'Month') => {
  const s = String(v || '').slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(s)) throw fail(400, `${label} must be YYYY-MM.`);
  return s + '-01';
};
