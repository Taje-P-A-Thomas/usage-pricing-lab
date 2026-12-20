import { F } from '@pillar/core/fmt';
export const usd = (v, d = 0) => (Number.isFinite(v) ? F.m(v, 'USD', d) : '∞');
export const units = (v) => (v == null ? '—' : Math.round(v).toLocaleString());
export const pct = (v, d = 0) => (v == null || !Number.isFinite(v) ? '—' : `${(v * 100).toFixed(d)}%`);
export const monthLabel = (k) => { const [y, m] = k.split('-'); return new Date(Date.UTC(+y, +m - 1, 1)).toLocaleString('en', { month: 'short', year: '2-digit', timeZone: 'UTC' }); };
export const livePlans = (d) => { const live = d.models.find((m) => m.is_live); return { live, plans: d.plans.filter((p) => p.model_id === live?.id) }; };
