'use client';
import { useMemo, useState } from 'react';
import { PageHead, Card, Kpi, Chart, Num, Tabs, useAutosave, SaveState } from '@pillar/core/ui';
import { api, F, toCSV, download } from '@pillar/core/fmt';
import { project, currentBook, ASSUMPTION_META, DEFAULT_ASSUMPTIONS } from '@/lib/pricing';
import { usd, pct, monthLabel, livePlans } from './util';
import Link from 'next/link';

/** @param {{ data: import('@/lib/types').AllData }} props */
export default function Projection({ data }) {
  const [models, setModels] = useState(data.models);
  const [mid, setMid] = useState((data.models.find((m) => m.is_live) || data.models[0])?.id);
  const model = models.find((m) => m.id === mid);
  const plans = data.plans.filter((p) => p.model_id === mid);
  const [a, setA] = useState({ ...DEFAULT_ASSUMPTIONS, ...(model?.assumptions || {}) });
  const [view, setView] = useState('mrr');
  const state = useAutosave(
    a,
    (v) =>
      api(`/api/models/${mid}`, { method: 'PATCH', body: { assumptions: v } }).then((r) =>
        setModels((ms) => ms.map((m) => (m.id === mid ? r.model : m))),
      ),
    [mid],
  );
  // The projection starts from today's paying customers, so month 1 follows on from the Overview's MRR.
  const livePl = useMemo(() => livePlans(data).plans, [data]);
  const bookFor = (/** @type {import('@/lib/types').PriceList} */ m) =>
    currentBook(
      data.customers,
      data.usage,
      livePl,
      data.plans.filter((x) => x.model_id === m.id),
      m.is_live,
    );
  const B = useMemo(
    () =>
      model
        ? bookFor(model)
        : /** @type {ReturnType<typeof bookFor>} */ ({ month: null, book: [] }),
    [model, data, livePl],
  ); // eslint-disable-line
  const P = useMemo(() => project(plans, a, B.book), [plans, a, B]);
  const all = useMemo(
    () =>
      models.map((m) => ({
        m,
        p: project(
          data.plans.filter((x) => x.model_id === m.id),
          m.id === mid ? a : { ...DEFAULT_ASSUMPTIONS, ...m.assumptions },
          bookFor(m).book,
        ),
      })),
    [models, a, mid, data, livePl],
  ); // eslint-disable-line
  const pick = (/** @type {number} */ id) => {
    const m = /** @type {import('@/lib/types').PriceList} */ (models.find((x) => x.id === id));
    setMid(id);
    setA({ ...DEFAULT_ASSUMPTIONS, ...m.assumptions });
  };
  const L = P.rows.map((r) => `M${r.m}`);
  // MRR and customers open with today's actual figure ("Now"), so the line visibly carries on from it.
  const N = P.now ? [P.now] : [];
  const LN = [...(P.now ? ['Now'] : []), ...L];
  const chart =
    view === 'mrr' ? (
      <Chart
        kind="bar"
        labels={LN}
        stacks={[
          { name: 'Base fees', color: '#0f766e', data: [...N, ...P.rows].map((r) => r.base) },
          { name: 'Usage', color: '#5eead4', data: [...N, ...P.rows].map((r) => r.overage) },
        ]}
        yFmt={(v) => F.k(v, 'USD')}
      />
    ) : view === 'cash' ? (
      <Chart
        kind="line"
        labels={L}
        series={[{ name: 'Cash', color: '#0f766e', data: P.rows.map((r) => r.cash), area: true }]}
        refLines={[{ v: 0, label: 'Out of cash' }]}
        yFmt={(v) => F.k(v, 'USD')}
      />
    ) : view === 'cust' ? (
      <Chart
        kind="line"
        labels={LN}
        series={[
          {
            name: 'Active customers',
            color: '#2563eb',
            data: [...N, ...P.rows].map((r) => r.customers),
          },
        ]}
        yFmt={(v) => F.n(v, 0)}
      />
    ) : (
      <Chart
        kind="line"
        labels={L}
        series={[
          { name: 'Revenue', color: '#0f766e', data: P.rows.map((r) => r.rev) },
          {
            name: 'Costs incl. acquisition',
            color: '#dc2626',
            data: P.rows.map((r) => r.cost + r.acq + r.fixed),
          },
        ]}
        yFmt={(v) => F.k(v, 'USD')}
      />
    );
  return (
    <>
      <PageHead
        title="Projection"
        sub="Forward model from a price list's plans (mix, churn, typical usage) and these growth assumptions."
      >
        <select value={mid} onChange={(e) => pick(+e.target.value)} style={{ width: 'auto' }}>
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
              {m.is_live ? ' (live)' : ''}
            </option>
          ))}
        </select>
        <SaveState state={state} />
        <button
          className="btn ghost"
          onClick={() =>
            download(
              `projection-${model?.name}.csv`,
              toCSV([
                [
                  'month',
                  'customers',
                  'base_usd',
                  'usage_usd',
                  'revenue',
                  'serve_and_fees',
                  'acquisition',
                  'fixed',
                  'net',
                  'cash',
                ],
                ...P.rows.map((r) => [
                  r.m,
                  r.customers.toFixed(1),
                  r.base.toFixed(2),
                  r.overage.toFixed(2),
                  r.rev.toFixed(2),
                  r.cost.toFixed(2),
                  r.acq.toFixed(2),
                  r.fixed,
                  r.net.toFixed(2),
                  r.cash.toFixed(2),
                ]),
              ]),
              'text/csv',
            )
          }
        >
          CSV
        </button>
      </PageHead>
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Kpi
          label={`MRR in month ${P.a.months}`}
          value={usd(P.end.rev)}
          note={`${F.n(P.end.customers, 0)} customers, ${pct(P.usageShare)} from usage`}
        />
        <Kpi
          label="Monthly break-even"
          value={P.breakEven ? `Month ${P.breakEven}` : 'Not reached'}
          tone={P.breakEven ? 'ok' : 'warn'}
        />
        <Kpi
          label={P.zero ? 'Runs out of cash' : 'Lowest cash point'}
          value={P.zero ? `Month ${P.zero}` : usd(P.minCash)}
          tone={P.zero ? 'bad' : 'ok'}
        />
        <Kpi
          label="Blended LTV : CAC"
          value={(() => {
            const t = plans.reduce((x, p) => x + p.mix, 0) || 1;
            const L = P.unit.reduce((x, u) => x + (u.ltv * u.p.mix) / t, 0),
              Cc = P.unit.reduce((x, u) => x + (u.cac * u.p.mix) / t, 0);
            return Cc ? `${(L / Cc).toFixed(1)}×` : '∞';
          })()}
          note="Weighted by plan mix"
        />
      </div>
      <div className="grid proj-grid">
        <Card title="Growth assumptions" sub="Saved with this price list.">
          <div className="grid g2">
            {ASSUMPTION_META.map(([k, l, suf, step]) => (
              <div key={k} className="stack">
                <Num
                  label={l}
                  suffix={suf}
                  value={a[k]}
                  step={step}
                  min={0}
                  onChange={(v) => setA((s) => ({ ...s, [k]: v }))}
                />
              </div>
            ))}
          </div>
          <p className="note">
            Plan mix, churn and typical usage come from the plans.{' '}
            <Link href="/pricing">Edit them on Pricing</Link>.
          </p>
        </Card>
        <Card
          title="Projection"
          sub={
            P.now
              ? `Starts from your ${F.n(P.now.customers)} paying customers in ${monthLabel(/** @type {string} */ (B.month))} ` +
                `(${usd(P.now.rev)} MRR${model?.is_live ? '' : ", repriced onto this list's cheapest plan for each"}), ` +
                `then adds new customers each month.`
              : 'No usage logged yet, so this starts from zero customers.'
          }
        >
          <Tabs
            tabs={[
              ['mrr', 'MRR'],
              ['cash', 'Cash'],
              ['cust', 'Customers'],
              ['pl', 'Revenue vs costs'],
            ]}
            value={view}
            onChange={setView}
          />
          {chart}
        </Card>
      </div>
      <Card
        title="Unit economics by plan"
        sub="LTV adds up monthly gross margin (after payment fees) as usage grows, weighted by the chance the customer is still there."
        style={{ marginTop: 16 }}
      >
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>Plan</th>
                <th>First-month bill</th>
                <th>Gross margin</th>
                <th>Avg lifetime</th>
                <th>LTV</th>
                <th>CAC</th>
                <th>LTV : CAC</th>
                <th>CAC payback</th>
              </tr>
            </thead>
            <tbody>
              {P.unit.map((u) => (
                <tr key={u.p.id}>
                  <td>
                    <b>{u.p.name}</b>
                    <div className="note">
                      {u.p.mix}% of new customers · {u.p.churn}% churn
                    </div>
                  </td>
                  <td>{usd(u.first.total)}</td>
                  <td>{pct(u.first.pct)}</td>
                  <td>{Number.isFinite(u.life) ? `${u.life.toFixed(0)} months` : '∞'}</td>
                  <td>{usd(u.ltv)}</td>
                  <td>{usd(u.cac)}</td>
                  <td>
                    <span
                      className={'tag ' + (u.ratio >= 3 ? 'ok' : u.ratio >= 1 ? 'warn' : 'bad')}
                    >
                      {u.ratio.toFixed(1)}×
                    </span>
                  </td>
                  <td>{u.payback ? `${u.payback} months` : 'Over 10 years'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="Compare price lists" style={{ marginTop: 16 }}>
        <div className="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th>Price list</th>
                <th>MRR at end</th>
                <th>Usage share</th>
                <th>Break-even</th>
                <th>Lowest cash</th>
              </tr>
            </thead>
            <tbody>
              {all.map(({ m, p }) => (
                <tr
                  key={m.id}
                  className={m.id === mid ? 'sel' : 'clickable'}
                  onClick={() => pick(m.id)}
                >
                  <td>
                    <b>{m.name}</b>
                    {m.is_live && (
                      <span className="tag ok" style={{ marginLeft: 6 }}>
                        Live
                      </span>
                    )}
                  </td>
                  <td>{usd(p.end.rev)}</td>
                  <td>{pct(p.usageShare)}</td>
                  <td>{p.breakEven ? `Month ${p.breakEven}` : '—'}</td>
                  <td className={p.minCash < 0 ? 'badc' : ''}>{usd(p.minCash)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
