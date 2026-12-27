import { F, fix } from '@pillar/core/fmt';
/** @param {number} v @param {number} [d] */
export const usd = (v, d = 0) => (Number.isFinite(v) ? F.m(v, 'USD', d) : '∞');
/** @param {number | null | undefined} v */
export const units = (v) => (v == null ? '—' : F.n(v));
/** @param {number | null | undefined} v a share, 0.5 for 50% @param {number} [d] */
export const pct = (v, d = 0) => (v == null || !Number.isFinite(v) ? '—' : `${fix(v * 100, d)}%`);
/** @param {string} k YYYY-MM */
export const monthLabel = (k) => {
  const [y, m] = k.split('-');
  return new Date(Date.UTC(+y, +m - 1, 1)).toLocaleString('en', {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  });
};
/**
 * The live price list and its plans.
 * @param {Pick<import('@/lib/types').AllData, 'models' | 'plans'>} d
 */
export const livePlans = (d) => {
  const live = d.models.find((m) => m.is_live);
  return { live, plans: d.plans.filter((p) => p.model_id === live?.id) };
};
