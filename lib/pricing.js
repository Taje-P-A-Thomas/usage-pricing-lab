// Pure pricing and unit-economics maths. Money in USD.
export const DEFAULT_ASSUMPTIONS = {
  new_per_month: 12,
  growth: 4,
  expansion: 2.5,
  cac: 900,
  fixed_monthly: 30000,
  start_cash: 1000000,
  months: 36,
  payment_pct: 3,
};
/** @type {Array<[string, string, string, number]>} field, label, unit, step */
export const ASSUMPTION_META = [
  ['new_per_month', 'New customers in month 1', '', 1],
  ['growth', 'Growth in new customers', '%/mo', 0.5],
  ['expansion', 'Usage growth per customer', '%/mo', 0.5],
  ['cac', 'Default cost to acquire (plans without their own)', 'US$', 50],
  ['payment_pct', 'Payment fees', '% of revenue', 0.1],
  ['fixed_monthly', 'Team & fixed costs', 'US$/mo', 1000],
  ['start_cash', 'Starting cash', 'US$', 10000],
  ['months', 'Months to project', '', 6],
];
export function bill(plan, units) {
  const u = Math.max(0, +units || 0);
  const over = Math.max(0, u - plan.included);
  const base = +plan.base_fee,
    overage = over * plan.overage,
    total = base + overage;
  const cost = u * plan.unit_cost + +plan.serve_cost;
  return {
    units: u,
    base,
    overUnits: over,
    overage,
    total,
    cost,
    margin: total - cost,
    pct: total ? (total - cost) / total : 0,
  };
}
export function cheapest(plans, units) {
  let best = null;
  for (const p of plans) {
    const b = bill(p, units);
    if (!best || b.total < best.b.total) best = { p, b };
  }
  return best;
}
// Usage where moving from plan a to plan b becomes cheaper for the customer, if any (searches 0..10M).
export function switchPoint(a, b) {
  const f = (u) => bill(b, u).total - bill(a, u).total;
  let lo = 0,
    hi = 1e7;
  if (f(lo) <= 0) return 0;
  if (f(hi) > 0) return null;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (f(m) > 0) lo = m;
    else hi = m;
  }
  return Math.ceil(hi);
}
export const monthKey = (d) => String(d).slice(0, 7);
export function addMonths(key, n) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
export function monthsBetween(a, b) {
  const [y1, m1] = a.split('-').map(Number),
    [y2, m2] = b.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}
// Actuals from customers + usage log under a set of plans.
export function actuals(customers, usage, plans, { reprice = null } = {}) {
  const planBy = Object.fromEntries(plans.map((p) => [p.id, p]));
  const months = [...new Set(usage.map((u) => monthKey(u.month)))].sort();
  const byMonth = Object.fromEntries(
    months.map((m) => [
      m,
      { m, base: 0, overage: 0, total: 0, cost: 0, customers: 0, units: 0, perCust: {} },
    ]),
  );
  const custBy = Object.fromEntries(customers.map((c) => [c.id, c]));
  for (const u of usage) {
    const c = custBy[u.customer_id];
    if (!c) continue;
    const mk = monthKey(u.month);
    const row = byMonth[mk];
    let plan = planBy[c.plan_id];
    if (reprice) plan = cheapest(reprice, u.units)?.p;
    if (!plan) continue;
    const b = bill(plan, u.units);
    row.base += b.base;
    row.overage += b.overage;
    row.total += b.total;
    row.cost += b.cost;
    row.units += b.units;
    row.customers += 1;
    row.perCust[c.id] = b.total;
  }
  const series = months.map((m) => byMonth[m]);
  // Net revenue retention: revenue now from customers who paid 12 (or fewer, if less history) months ago vs their revenue then.
  let nrr = null,
    grr = null,
    nrrSpan = 0;
  if (series.length >= 2) {
    const last = series[series.length - 1];
    const span = Math.min(12, series.length - 1);
    const then = series[series.length - 1 - span];
    nrrSpan = span;
    const ids = Object.keys(then.perCust);
    const t0 = ids.reduce((s, id) => s + then.perCust[id], 0);
    const t1 = ids.reduce((s, id) => s + (last.perCust[id] || 0), 0);
    const g1 = ids.reduce((s, id) => s + Math.min(then.perCust[id], last.perCust[id] || 0), 0);
    if (t0) {
      nrr = t1 / t0;
      grr = g1 / t0;
    }
  }
  return { months, series, nrr, grr, nrrSpan };
}
// Paying customers in the latest logged month, each with their plan and units, as the projection's starting book.
// Under a price list that isn't the live one, each customer is moved to that list's cheapest plan for their usage.
export function currentBook(customers, usage, livePlanList, plans, isLive) {
  if (!usage.length || !plans.length) return { month: null, book: [] };
  const lastM = usage.reduce((m, u) => (monthKey(u.month) > m ? monthKey(u.month) : m), '');
  const liveBy = Object.fromEntries(livePlanList.map((p) => [p.id, p]));
  const custBy = Object.fromEntries(customers.map((c) => [c.id, c]));
  const book = [];
  for (const u of usage) {
    if (monthKey(u.month) !== lastM) continue;
    const c = custBy[u.customer_id];
    if (!c) continue;
    const p = isLive ? liveBy[c.plan_id] : cheapest(plans, u.units)?.p;
    if (p) book.push({ p, units: +u.units });
  }
  return { month: lastM, book };
}
// Forward projection: starts from today's paying customers (if given), then new cohorts arrive with the
// plan mix and typical usage; everyone churns by plan and usage expands.
export function project(plans, a0, book = []) {
  const a = { ...DEFAULT_ASSUMPTIONS, ...a0 };
  const months = Math.round(Math.min(60, Math.max(6, a.months)));
  const live = plans.filter((p) => p.mix > 0);
  const mixT = live.reduce((s, p) => s + +p.mix, 0) || 1;
  // Existing customers count as a cohort that started last month (age 1 in month 1).
  /** @type {Array<{ p: any, n: number, start: number, units0?: number }>} */
  const cohorts = book.map((b) => ({ p: b.p, n: 1, start: 0, units0: b.units }));
  let cash = a.start_cash;
  const rows = [];
  let breakEven = null,
    zero = null;
  for (let m = 1; m <= months; m++) {
    const n = a.new_per_month * (1 + a.growth / 100) ** (m - 1);
    let acq = 0;
    for (const p of live) {
      const k = (n * p.mix) / mixT;
      cohorts.push({ p, n: k, start: m });
      acq += k * (+p.cac || a.cac);
    }
    let base = 0,
      overage = 0,
      cost = 0,
      count = 0;
    for (const c of cohorts) {
      const age = m - c.start;
      const alive = c.n * (1 - c.p.churn / 100) ** age;
      const units = (c.units0 ?? c.p.typical_units) * (1 + a.expansion / 100) ** age;
      const b = bill(c.p, units);
      base += alive * b.base;
      overage += alive * b.overage;
      cost += alive * b.cost;
      count += alive;
    }
    const rev = base + overage;
    const pay = (rev * a.payment_pct) / 100;
    const net = rev - cost - pay - acq - a.fixed_monthly;
    cash += net;
    if (breakEven == null && net >= 0) breakEven = m;
    if (zero == null && cash < 0) zero = m;
    rows.push({
      m,
      base,
      overage,
      rev,
      cost: cost + pay,
      acq,
      fixed: +a.fixed_monthly,
      net,
      cash,
      customers: count,
      newC: n,
    });
  }
  // Per-plan unit economics over a 60-month horizon, with usage expansion, discounted by churn.
  const unit = plans.map((p) => {
    let ltv = 0,
      cum = 0,
      payback = null;
    const cac = +p.cac || a.cac;
    for (let t = 0; t < 120; t++) {
      const s = (1 - p.churn / 100) ** t;
      const b = bill(p, p.typical_units * (1 + a.expansion / 100) ** t);
      const gm = b.margin - (b.total * a.payment_pct) / 100;
      ltv += s * gm;
      cum += gm;
      if (payback == null && cum >= cac) payback = t + 1;
    }
    const b0 = bill(p, p.typical_units);
    return {
      p,
      cac,
      first: b0,
      ltv,
      ratio: cac ? ltv / cac : Infinity,
      payback,
      life: p.churn ? 100 / p.churn : Infinity,
    };
  });
  const end = rows[rows.length - 1];
  let now = null;
  if (book.length) {
    now = { base: 0, overage: 0, rev: 0, customers: book.length };
    for (const b of book) {
      const x = bill(b.p, b.units);
      now.base += x.base;
      now.overage += x.overage;
      now.rev += x.total;
    }
  }
  return {
    a: { ...a, months },
    now,
    rows,
    unit,
    breakEven,
    zero,
    minCash: Math.min(...rows.map((r) => r.cash)),
    end,
    usageShare: end.rev ? end.overage / end.rev : 0,
  };
}
