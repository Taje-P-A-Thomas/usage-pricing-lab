import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import {
  bill,
  cheapest,
  switchPoint,
  addMonths,
  monthsBetween,
  actuals,
  currentBook,
  project,
} from '../lib/pricing.js';

register('./helpers/next-resolve.mjs', import.meta.url);
const { planFields, assumptions, month } = await import('../lib/fields.js');

/** @param {number | null} a @param {number} b @param {number} [eps] */
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(Number(a) - b) < eps, `${a} is not ${b}`);
const payg = {
  id: 1,
  name: 'Pay as you go',
  base_fee: 0,
  included: 0,
  overage: 0.1,
  unit_cost: 0.01,
  serve_cost: 0,
};
const pro = {
  id: 2,
  name: 'Pro',
  base_fee: 99,
  included: 2000,
  overage: 0.05,
  unit_cost: 0.01,
  serve_cost: 5,
};

test('bill charges the base fee plus overage past the included units', () => {
  const b = bill(pro, 3000);
  assert.equal(b.overUnits, 1000);
  close(b.overage, 50);
  close(b.total, 149);
  close(b.cost, 35); // 3,000 units x US$0.01 + US$5 to serve
  close(b.margin, 114);
  close(b.pct, 114 / 149);
  assert.equal(bill(pro, -5).units, 0);
});

test('cheapest picks the lowest bill and switchPoint finds where plans cross', () => {
  assert.equal(cheapest([payg, pro], 500)?.p.name, 'Pay as you go'); // US$50 vs US$99
  assert.equal(cheapest([payg, pro], 1500)?.p.name, 'Pro'); // US$150 vs US$99
  const starter = { ...pro, base_fee: 49.95, included: 1000 };
  assert.equal(switchPoint(payg, starter), 500); // US$49.95 buys 499.5 units at US$0.10
  assert.equal(switchPoint(starter, payg), 0);
  assert.equal(switchPoint(pro, { ...pro, base_fee: 120 }), null); // never cheaper
});

test('month arithmetic', () => {
  assert.equal(addMonths('2026-11', 3), '2027-02');
  assert.equal(addMonths('2026-01', -1), '2025-12');
  assert.equal(monthsBetween('2026-11', '2027-02'), 3);
});

test('actuals bill usage by month and work out net revenue retention', () => {
  const customers = [
    { id: 'a', plan_id: 2 },
    { id: 'b', plan_id: 1 },
  ];
  const usage = [
    { customer_id: 'a', month: '2026-01-01', units: 1000 },
    { customer_id: 'b', month: '2026-01-01', units: 500 },
    { customer_id: 'a', month: '2026-02-01', units: 4000 },
  ];
  const r = actuals(customers, usage, [payg, pro]);
  assert.deepEqual(r.months, ['2026-01', '2026-02']);
  close(r.series[0].total, 149); // 99 + 50
  close(r.series[1].total, 199); // 99 + 2,000 x 0.05
  close(r.nrr, 199 / 149);
  close(r.grr, 99 / 149);
  const book = currentBook(customers, usage, [payg, pro], [payg, pro], true);
  assert.equal(book.month, '2026-02');
  assert.equal(book.book.length, 1);
});

test('project keeps cash in step with monthly net and reports unit economics', () => {
  /** @type {import('../lib/types.js').Plan} */
  const plan = {
    ...pro,
    model_id: 1,
    position: 0,
    mix: 100,
    churn: 5,
    typical_units: 2000,
    cac: 400,
  };
  const r = project([plan], {
    new_per_month: 10,
    growth: 0,
    expansion: 0,
    months: 12,
    start_cash: 100000,
    fixed_monthly: 5000,
    payment_pct: 0,
  });
  assert.equal(r.rows.length, 12);
  const sum = r.rows.reduce((s, x) => s + x.net, 0);
  close(r.end.cash, 100000 + sum);
  close(r.rows[0].customers, 10);
  close(r.rows[0].acq, 4000);
  close(r.rows[0].rev, 990);
  const u = r.unit[0];
  close(u.first.margin, 74); // 99 - 20 - 5
  assert.equal(u.payback, 6); // 6 x US$74 covers the US$400 CAC
  close(u.life, 20);
  assert.equal(project([plan], { months: 2 }).rows.length, 6); // at least six months
});

test('plan fields and assumptions are cleaned', () => {
  const p = planFields({ name: 'Team', churn: 150, overage: -1 });
  assert.equal(p.churn, 100);
  assert.equal(p.overage, 0);
  assert.throws(() => planFields({ name: '' }), /Name the plan/);
  const a = assumptions({ growth: 80, months: 100 });
  assert.equal(a.growth, 50);
  assert.equal(a.months, 60);
  assert.equal(month('2026-03'), '2026-03-01');
});
