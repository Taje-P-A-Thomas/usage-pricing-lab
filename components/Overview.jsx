'use client';
import { useMemo } from 'react';
import Link from 'next/link';
import { PageHead, Card, Kpi, Chart, Empty } from '@pillar/core/ui';
import { F, signed } from '@pillar/core/fmt';
import { actuals, bill, cheapest } from '@/lib/pricing';
import { usd, units, pct, monthLabel, livePlans } from './util';

/** @param {{ data: import('@/lib/types').AllData }} props */
export default function Overview({ data }) {
  const { live, plans } = livePlans(data);
  const A = useMemo(() => actuals(data.customers, data.usage, plans), [data, plans]);
  const s = A.series;
  const last = s[s.length - 1];
  const prev = s[s.length - 2];
  if (!last)
    return (
      <>
        <PageHead title="Overview" />
        <Card>
          <Empty title="No usage logged yet">
            Add customers and their monthly usage on the <Link href="/customers">Customers</Link>{' '}
            page.
          </Empty>
        </Card>
      </>
    );
  /** @type {Record<number, import('@/lib/types').Usage>} */
  const lastUse = {};
  for (const u of data.usage) lastUse[u.customer_id] = u; // usage is sorted by month
  const planBy = Object.fromEntries(plans.map((p) => [p.id, p]));
  const rows = data.customers
    .filter((c) => lastUse[c.id]?.month === last.m && planBy[/** @type {number} */ (c.plan_id)])
    .map((c) => {
      const u = lastUse[c.id].units;
      const b = bill(planBy[/** @type {number} */ (c.plan_id)], u);
      // The customer is on a live plan, so the live list has at least one.
      const best =
        /** @type {{ p: import('@/lib/types').Plan, b: import('@/lib/pricing').Bill }} */ (
          cheapest(plans, u)
        );
      return { c, u, b, best: best.p.id !== c.plan_id ? best : null };
    })
    .sort((a, b) => b.b.total - a.b.total);
  const churned = data.customers.filter((c) => c.churned_on && c.churned_on >= s[0].m).length;
  const started = new Set(data.usage.filter((u) => u.month === s[0].m).map((u) => u.customer_id))
    .size;
  const avgCac = data.customers.length
    ? data.customers.reduce((x, c) => x + +c.cac, 0) / data.customers.length
    : 0;
  const avgMargin = last.customers ? (last.total - last.cost) / last.customers : 0;
  const growth = prev?.total ? last.total / prev.total - 1 : null;
  const byPlan = plans.map((p) =>
    rows.filter((r) => r.c.plan_id === p.id).reduce((x, r) => x + r.b.total, 0),
  );
  const misfit = rows.filter((r) => r.best);
  return (
    <>
      <PageHead
        title="Overview"
        sub={`Actual results under the live price list (${live?.name || 'none'}), from logged usage. Latest month: ${monthLabel(last.m)}.`}
      />
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Kpi
          label="MRR"
          value={usd(last.total)}
          note={growth == null ? '' : `${signed(growth * 100, 1)}% vs last month`}
          tone={growth == null ? '' : growth >= 0 ? 'ok' : 'bad'}
        />
        <Kpi
          label="From usage (overage)"
          value={pct(last.overage / last.total)}
          note={`${usd(last.base)} base fees, ${usd(last.overage)} usage`}
        />
        <Kpi
          label="Gross margin"
          value={pct((last.total - last.cost) / last.total, 1)}
          note={`${usd(last.cost)} to serve`}
          tone={(last.total - last.cost) / last.total >= 0.7 ? 'ok' : 'warn'}
        />
        <Kpi
          label={`Net revenue retention (${A.nrrSpan} mo)`}
          value={pct(A.nrr)}
          note={`Gross retention ${pct(A.grr)}`}
          tone={Number(A.nrr) >= 1 ? 'ok' : Number(A.nrr) >= 0.9 ? 'warn' : 'bad'}
        />
        <Kpi
          label="Paying customers"
          value={last.customers}
          note={`${churned} churned in the period, of ${started} at the start`}
        />
        <Kpi
          label="Units metered"
          value={F.k(last.units)}
          note={`${units(last.units / last.customers)} per customer`}
        />
        <Kpi
          label="CAC payback (average)"
          value={avgMargin > 0 ? `${(avgCac / avgMargin).toFixed(1)} months` : '—'}
          note={`${usd(avgCac)} CAC vs ${usd(avgMargin)} margin a month`}
        />
        <Kpi
          label="On a pricier plan than they need"
          value={misfit.length}
          note="Customers who would pay less on another tier"
          tone={misfit.length ? 'warn' : 'ok'}
        />
      </div>
      <div className="grid g2">
        <Card title="MRR by month">
          <Chart
            kind="bar"
            labels={s.map((r) => monthLabel(r.m))}
            stacks={[
              { name: 'Base fees', color: '#0f766e', data: s.map((r) => r.base) },
              { name: 'Usage', color: '#5eead4', data: s.map((r) => r.overage) },
            ]}
            yFmt={(v) => F.k(v, 'USD')}
          />
        </Card>
        <div className="stack">
          <Card title="Gross margin by month">
            <Chart
              kind="line"
              h={200}
              labels={s.map((r) => monthLabel(r.m))}
              series={[
                {
                  name: 'Gross margin %',
                  color: '#0f766e',
                  area: true,
                  data: s.map((r) => (r.total ? ((r.total - r.cost) / r.total) * 100 : 0)),
                },
              ]}
              yMin={0}
              yMax={100}
              yFmt={(v) => `${v.toFixed(0)}%`}
              legend={false}
            />
          </Card>
          <Card
            title="Revenue by plan"
            sub={`${monthLabel(last.m)}, ${usd(byPlan.reduce((a, b) => a + b, 0))} in total`}
          >
            <Chart
              kind="donut"
              size={170}
              labels={plans.map((p) => p.name)}
              values={byPlan}
              colors={plans.map(
                (_, i) =>
                  ['#0f766e', '#14b8a6', '#5eead4', '#134e4a', '#99f6e4', '#0d9488', '#2dd4bf'][
                    i % 7
                  ],
              )}
              fmt={(v) => usd(v)}
              center={usd(byPlan.reduce((a, b) => a + b, 0))}
              centerSub="MRR"
            />
          </Card>
        </div>
      </div>
      <Card
        title={`Customers in ${monthLabel(last.m)}`}
        sub="Sorted by bill. A note appears where another tier would be cheaper for the customer: a risk of downgrade, or a chance to upgrade."
        style={{ marginTop: 16 }}
      >
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Plan</th>
                <th>Units</th>
                <th>Base</th>
                <th>Usage</th>
                <th>Bill</th>
                <th>Margin</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 15).map(({ c, u, b, best }) => (
                <tr key={c.id}>
                  <td>
                    <b>{c.name}</b>
                    <div className="note">{c.segment}</div>
                  </td>
                  <td>{planBy[/** @type {number} */ (c.plan_id)].name}</td>
                  <td>{units(u)}</td>
                  <td>{usd(b.base)}</td>
                  <td>{usd(b.overage)}</td>
                  <td>
                    <b>{usd(b.total)}</b>
                  </td>
                  <td>{pct(b.pct)}</td>
                  <td>
                    {best && (
                      <span className="tag warn">
                        {best.p.name} saves them {usd(b.total - best.b.total)}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length > 15 && (
          <div className="note" style={{ marginTop: 8 }}>
            <Link href="/customers">See all {rows.length} customers →</Link>
          </div>
        )}
      </Card>
    </>
  );
}
