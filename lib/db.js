import { createDb } from '@pillar/core/db';
import { OWNED } from './owned.js';
import { rng } from '@pillar/core/fmt';
import { DEFAULT_ASSUMPTIONS, cheapest, addMonths } from './pricing.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS ue_models (
  id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES ue_users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', assumptions JSONB NOT NULL DEFAULT '{}', is_live BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ue_plans (
  id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES ue_users(id) ON DELETE CASCADE,
  model_id INT NOT NULL REFERENCES ue_models(id) ON DELETE CASCADE, name TEXT NOT NULL,
  base_fee REAL NOT NULL DEFAULT 0, included REAL NOT NULL DEFAULT 0, overage REAL NOT NULL DEFAULT 0,
  unit_cost REAL NOT NULL DEFAULT 0, serve_cost REAL NOT NULL DEFAULT 0,
  mix REAL NOT NULL DEFAULT 0, churn REAL NOT NULL DEFAULT 3, typical_units REAL NOT NULL DEFAULT 0, position INT NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS ue_customers (
  id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES ue_users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, segment TEXT NOT NULL DEFAULT '', plan_id INT REFERENCES ue_plans(id) ON DELETE SET NULL,
  start_month DATE NOT NULL, cac REAL NOT NULL DEFAULT 0, churned_on DATE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ue_usage (
  id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES ue_users(id) ON DELETE CASCADE,
  customer_id INT NOT NULL REFERENCES ue_customers(id) ON DELETE CASCADE, month DATE NOT NULL, units REAL NOT NULL CHECK (units >= 0),
  UNIQUE (customer_id, month)
);
ALTER TABLE ue_plans ADD COLUMN IF NOT EXISTS cac REAL NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS ue_usage_user ON ue_usage (user_id, month);
`;
const PLAN_SETS = {
  'Launch pricing': {
    live: true,
    notes: 'Three tiers with a base fee and metered overage. The product meters API calls.',
    a: DEFAULT_ASSUMPTIONS,
    plans: [
      ['Starter', 49, 2000, 0.03, 0.004, 3, 45, 5.5, 2400, 350],
      ['Growth', 199, 15000, 0.02, 0.004, 6, 40, 3, 18000, 1800],
      ['Scale', 799, 80000, 0.012, 0.0035, 18, 15, 1.4, 95000, 9000],
    ],
  },
  'Pure pay-as-you-go': {
    live: false,
    notes:
      'No base fee; everyone pays per call with volume steps. Tests lower friction vs. less predictable revenue.',
    a: { ...DEFAULT_ASSUMPTIONS, new_per_month: 18, cac: 600 },
    plans: [
      ['Pay as you go', 0, 0, 0.035, 0.004, 3, 70, 6.5, 3000, 250],
      ['Committed volume', 150, 0, 0.022, 0.004, 6, 30, 2.5, 30000, 2500],
    ],
  },
  'Higher base, more included': {
    live: false,
    notes: 'Raise base fees ~30% but include twice the units, to make revenue more predictable.',
    a: DEFAULT_ASSUMPTIONS,
    plans: [
      ['Starter', 69, 4000, 0.03, 0.004, 3, 45, 5, 2400, 350],
      ['Growth', 259, 30000, 0.02, 0.004, 6, 40, 2.8, 18000, 1800],
      ['Scale', 999, 160000, 0.012, 0.0035, 18, 15, 1.3, 95000, 9000],
    ],
  },
};
const A = [
  'Blue Mahoe',
  'Coral Bay',
  'Lignum',
  'Hummingbird',
  'Seaview',
  'Red Stripe Lane',
  'Ackee Tree',
  'Breadfruit',
  'Pimento',
  'Silk Cotton',
  'Mango Walk',
  'Cedar Valley',
  'Harbourline',
  'Sorrel',
  'Trade Winds',
  'Lime Key',
  'Guinep',
  'Mountain Mist',
];
const B = [
  'Logistics',
  'Clinics',
  'Analytics',
  'Retail',
  'Learning',
  'Fintech',
  'Studios',
  'Foods',
  'Travel',
  'Realty',
  'Media',
  'Health',
  'Couriers',
  'Labs',
];
const SEG = ['SMB', 'SMB', 'SMB', 'Mid-market', 'Mid-market', 'Enterprise'];
export function lastFullMonth() {
  const d = new Date(Date.now() - 5 * 3600e3);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
}
/** @type {import('@pillar/core/db').SeedUser} */
export async function seedUser(c, uid) {
  const R = rng(uid * 7907 + 3);
  /** @type {import('./types.js').Plan[]} */
  let livePlans = [];
  for (const [name, s] of Object.entries(PLAN_SETS)) {
    const mid = (
      await c.query(
        'INSERT INTO ue_models (user_id, name, notes, assumptions, is_live) VALUES ($1,$2,$3,$4,$5) RETURNING id',
        [uid, name, s.notes, s.a, s.live],
      )
    ).rows[0].id;
    for (const [i, [pn, base, inc, over, uc, serve, mix, churn, typ, pcac]] of s.plans.entries()) {
      const p = (
        await c.query(
          'INSERT INTO ue_plans (user_id, model_id, name, base_fee, included, overage, unit_cost, ' +
            'serve_cost, mix, churn, typical_units, position, cac) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ' +
            'RETURNING *',
          [uid, mid, pn, base, inc, over, uc, serve, mix, churn, typ, i, pcac],
        )
      ).rows[0];
      if (s.live) livePlans.push(p);
    }
  }
  const last = lastFullMonth();
  const first = addMonths(last, -11);
  const used = new Set();
  for (let i = 0; i < 38; i++) {
    let name;
    do {
      name = `${A[Math.floor(R() * A.length)]} ${B[Math.floor(R() * B.length)]}`;
    } while (used.has(name));
    used.add(name);
    const seg = SEG[Math.floor(R() * SEG.length)];
    const startOff = i < 14 ? 0 : Math.floor(R() * 11);
    const start = addMonths(first, startOff);
    let units =
      seg === 'Enterprise'
        ? 60000 + R() * 90000
        : seg === 'Mid-market'
          ? 9000 + R() * 25000
          : 500 + R() * 4500;
    const growth = (R() - 0.35) * 0.05;
    const churnAt = R() < 0.1 ? startOff + 2 + Math.floor(R() * 8) : null;
    // The live price list always has plans.
    let plan = /** @type {{ p: import('./types.js').Plan }} */ (cheapest(livePlans, units)).p;
    if (R() < 0.15) plan = livePlans[Math.max(0, livePlans.indexOf(plan) - 1)]; // some under-tiered
    const churnMonth = churnAt != null && churnAt <= 11 ? addMonths(first, churnAt) : null;
    const cid = (
      await c.query(
        'INSERT INTO ue_customers (user_id, name, segment, plan_id, start_month, cac, churned_on) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id',
        [
          uid,
          name,
          seg,
          plan.id,
          start + '-01',
          Math.round(
            (seg === 'Enterprise' ? 4000 : seg === 'Mid-market' ? 1400 : 500) * (0.7 + R() * 0.6),
          ),
          churnMonth ? churnMonth + '-01' : null,
        ],
      )
    ).rows[0].id;
    const vals = [];
    const ps = [];
    for (let m = startOff; m <= 11; m++) {
      const mk = addMonths(first, m);
      if (churnMonth && mk >= churnMonth) break;
      units = Math.max(50, units * (1 + growth + (R() - 0.5) * 0.08));
      ps.push(mk + '-01', Math.round(units));
      vals.push(`($1,$2,$${ps.length + 1},$${ps.length + 2})`);
    }
    if (vals.length)
      await c.query(
        `INSERT INTO ue_usage (user_id, customer_id, month, units) VALUES ${vals.join(',')}`,
        [uid, cid, ...ps],
      );
  }
}
export const db = createDb({
  app: 'saas-unit-economics',
  prefix: 'ue_',
  schema: SCHEMA,
  seedUser,
  owned: OWNED,
});
/** @template T @param {T} x @returns {T} */
export const plain = (x) => JSON.parse(JSON.stringify(x));
/** Postgres REAL columns can come back as text; make the plan's figures numbers. */
/** @param {import('pg').QueryResultRow} p @returns {import('./types.js').Plan} */
const NUMS = (p) =>
  /** @type {import('./types.js').Plan} */ ({
    ...p,
    base_fee: +p.base_fee,
    included: +p.included,
    overage: +p.overage,
    unit_cost: +p.unit_cost,
    serve_cost: +p.serve_cost,
    mix: +p.mix,
    churn: +p.churn,
    typical_units: +p.typical_units,
    cac: +p.cac,
  });
/** @param {number} uid @returns {Promise<import('./types.js').AllData>} */
export async function getAll(uid) {
  const [models, plans, customers, usage] = await Promise.all([
    db.q('SELECT * FROM ue_models WHERE user_id = $1 ORDER BY id', [uid]),
    db.q('SELECT * FROM ue_plans WHERE user_id = $1 ORDER BY model_id, position, id', [uid]),
    db.q(
      "SELECT id, name, segment, plan_id, to_char(start_month, 'YYYY-MM') AS start_month, cac, to_char(churned_on, 'YYYY-MM') AS churned_on FROM ue_customers WHERE user_id = $1 ORDER BY name",
      [uid],
    ),
    db.q(
      "SELECT id, customer_id, to_char(month, 'YYYY-MM') AS month, units FROM ue_usage WHERE user_id = $1 ORDER BY month",
      [uid],
    ),
  ]);
  return plain({
    models,
    plans: plans.map(NUMS),
    customers,
    usage: usage.map((u) => ({ ...u, units: +u.units })),
    lastFull: lastFullMonth(),
  });
}
