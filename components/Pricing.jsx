'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PageHead, Card, Chart, Modal, Kpi } from '@pillar/core/ui';
import { api, F } from '@pillar/core/fmt';
import { bill, switchPoint, actuals } from '@/lib/pricing';
import { usd, units, pct, livePlans } from './util';

/** @typedef {import('@/lib/types').Plan} Plan */
/** @typedef {Exclude<keyof Plan, 'id' | 'model_id' | 'position'>} PlanField */
/** @type {[PlanField, string, string][]} field, heading, unit ('text' for the name) */
const COLS = [
  ['name', 'Plan', 'text'],
  ['base_fee', 'Base fee / mo', 'US$'],
  ['included', 'Units included', ''],
  ['overage', 'Price per extra unit', 'US$'],
  ['unit_cost', 'Cost per unit', 'US$'],
  ['serve_cost', 'Cost per account / mo', 'US$'],
  ['typical_units', 'Typical usage', 'units'],
  ['mix', 'Share of new customers', '%'],
  ['churn', 'Monthly churn', '%'],
  ['cac', 'Cost to acquire', 'US$'],
];
const PAL = [
  '#0f766e',
  '#2563eb',
  '#7c3aed',
  '#d97706',
  '#db2777',
  '#0891b2',
  '#65a30d',
  '#475569',
];
/** @param {{ data: import('@/lib/types').AllData }} props */
export default function Pricing({ data }) {
  const router = useRouter();
  const [models, setModels] = useState(data.models);
  const [plans, setPlans] = useState(data.plans);
  const [mid, setMid] = useState((data.models.find((m) => m.is_live) || data.models[0])?.id);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [modal, setModal] = useState(
    /** @type {{ kind: 'new' | 'edit', name: string, notes: string, copy?: boolean } | null} */ (
      null
    ),
  );
  const model = models.find((m) => m.id === mid);
  const mp = plans.filter((p) => p.model_id === mid);
  const { plans: livePl, live } = livePlans({ models, plans });
  const maxU = Math.max(
    ...mp.map((p) => p.included * 2.5),
    ...mp.map((p) => p.typical_units * 1.5),
    1000,
  );
  const xs = Array.from({ length: 41 }, (_, i) => Math.round((maxU * i) / 40));
  const switches = mp
    .slice(0, -1)
    .map((p, i) => ({ a: p, b: mp[i + 1], u: switchPoint(p, mp[i + 1]) }));
  const reprice = useMemo(() => {
    if (!model || model.is_live || !mp.length) return null;
    const cur = actuals(data.customers, data.usage, livePl),
      nxt = actuals(data.customers, data.usage, livePl, { reprice: mp });
    const n = cur.series.length;
    if (!n) return null;
    const a = cur.series[n - 1],
      b = nxt.series[n - 1];
    const per = Object.keys(a.perCust)
      .map((id) => ({
        // Every billed customer is in the list.
        c: /** @type {import('@/lib/types').Customer} */ (data.customers.find((x) => x.id === +id)),
        was: a.perCust[id],
        now: b.perCust[id] || 0,
      }))
      .sort((x, y) => y.now - y.was - (x.now - x.was));
    /** @typedef {ReturnType<typeof actuals>} Actuals */
    const tot = (/** @type {Actuals} */ s) => s.series.reduce((x, r) => x + r.total, 0);
    const mar = (/** @type {Actuals} */ s) => s.series.reduce((x, r) => x + r.total - r.cost, 0);
    return {
      a,
      b,
      per,
      year: [tot(cur), tot(nxt)],
      margin: [mar(cur), mar(nxt)],
      more: per.filter((p) => p.now > p.was + 0.5).length,
      less: per.filter((p) => p.now < p.was - 0.5).length,
    };
  }, [model, mp, data, livePl]);
  /** @param {Plan} p @param {PlanField} k @param {string} v as typed */
  async function savePlan(p, k, v) {
    setErr('');
    const next = { ...p, [k]: k === 'name' ? v : +v };
    setPlans((ps) => ps.map((x) => (x.id === p.id ? next : x)));
    try {
      const r = await api(`/api/plans/${p.id}`, { method: 'PATCH', body: { [k]: v } });
      setPlans((ps) => ps.map((x) => (x.id === p.id ? { ...r.plan, ...numify(r.plan) } : x)));
    } catch (e) {
      setErr(/** @type {Error} */ (e).message);
    }
  }
  const numify = (/** @type {Plan} */ p) =>
    Object.fromEntries(COLS.filter((c) => c[2] !== 'text').map(([k]) => [k, +p[k]]));
  async function addPlan() {
    setErr('');
    try {
      const last = mp[mp.length - 1];
      const r = await api('/api/plans', {
        body: {
          model_id: mid,
          name: 'New plan',
          base_fee: last ? last.base_fee * 2 : 99,
          included: last ? last.included * 3 : 5000,
          overage: last ? last.overage * 0.8 : 0.02,
          unit_cost: last?.unit_cost ?? 0.006,
          typical_units: last ? last.included * 2 : 5000,
          churn: 2,
          mix: 0,
          cac: last?.cac ?? 500,
        },
      });
      setPlans((ps) => [...ps, { ...r.plan, ...numify(r.plan) }]);
    } catch (e) {
      setErr(/** @type {Error} */ (e).message);
    }
  }
  /** @param {Plan} p */
  async function delPlan(p) {
    setErr('');
    try {
      await api(`/api/plans/${p.id}`, { method: 'DELETE', body: {} });
      setPlans((ps) => ps.filter((x) => x.id !== p.id));
    } catch (e) {
      setErr(/** @type {Error} */ (e).message);
    }
  }
  async function makeLive() {
    setErr('');
    try {
      const r = await api(`/api/models/${mid}`, { method: 'PATCH', body: { is_live: true } });
      setModels((ms) => ms.map((m) => ({ ...m, is_live: m.id === mid })));
      setMsg(
        `${r.model.name} is now live. ${r.moved} customers moved to the cheapest plan for their latest usage.`,
      );
      router.refresh();
    } catch (e) {
      setErr(/** @type {Error} */ (e).message);
    }
  }
  /** @param {import('react').FormEvent} e */
  async function submitModal(e) {
    // The form is only on screen while the dialog is open.
    const form = /** @type {{ kind: string, name: string, notes: string, copy?: boolean }} */ (
      modal
    );
    e.preventDefault();
    setErr('');
    try {
      if (form.kind === 'new') {
        const r = await api('/api/models', {
          body: { name: form.name, notes: form.notes, copy_from: form.copy ? mid : undefined },
        });
        setModels((ms) => [...ms, r.model]);
        setPlans((ps) => [
          ...ps,
          ...r.plans.map((/** @type {Plan} */ p) => ({ ...p, ...numify(p) })),
        ]);
        setMid(r.model.id);
      } else {
        const r = await api(`/api/models/${mid}`, {
          method: 'PATCH',
          body: { name: form.name, notes: form.notes },
        });
        setModels((ms) => ms.map((m) => (m.id === mid ? r.model : m)));
      }
      setModal(null);
    } catch (x) {
      setErr(/** @type {Error} */ (x).message);
    }
  }
  async function delModel() {
    // The delete button belongs to the selected price list.
    if (
      !confirm(
        `Delete "${/** @type {import('@/lib/types').PriceList} */ (model).name}" and its plans?`,
      )
    )
      return;
    try {
      await api(`/api/models/${mid}`, { method: 'DELETE', body: {} });
      const rest = models.filter((m) => m.id !== mid);
      setModels(rest);
      setMid(rest[0]?.id);
    } catch (e) {
      setErr(/** @type {Error} */ (e).message);
    }
  }
  return (
    <>
      <PageHead
        title="Pricing"
        sub="Price lists with a base fee, included units and a price per extra unit. Changes save when you leave a field."
      >
        <button
          className="btn ghost"
          onClick={() =>
            setModal({
              kind: 'new',
              name: `${model?.name || 'Price list'} v2`,
              notes: '',
              copy: true,
            })
          }
        >
          New price list
        </button>
      </PageHead>
      <div className="model-tabs">
        {models.map((m) => (
          <button key={m.id} className={m.id === mid ? 'on' : ''} onClick={() => setMid(m.id)}>
            {m.name}
            {m.is_live && <span className="tag ok">Live</span>}
          </button>
        ))}
      </div>
      {err && (
        <div className="err" style={{ marginBottom: 10 }}>
          {err}
        </div>
      )}
      {msg && (
        <div className="callout" style={{ marginBottom: 10 }}>
          {msg}
        </div>
      )}
      {model && (
        <>
          <Card
            title={model.name}
            sub={model.notes}
            right={
              <div className="btns">
                <button
                  className="btn sm ghost"
                  onClick={() => setModal({ kind: 'edit', name: model.name, notes: model.notes })}
                >
                  Rename
                </button>
                {!model.is_live && (
                  <>
                    <button className="btn sm ghost" onClick={delModel}>
                      Delete
                    </button>
                    <button className="btn sm" onClick={makeLive}>
                      Make live
                    </button>
                  </>
                )}
              </div>
            }
          >
            <div className="tbl-wrap">
              <table className="plans">
                <thead>
                  <tr>
                    {COLS.map(([k, l, u]) => (
                      <th key={k}>
                        {l}
                        {u && u !== 'text' && <div className="note">{u}</div>}
                      </th>
                    ))}
                    <th>Bill at typical usage</th>
                    <th>Margin</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {mp.map((p, i) => {
                    const b = bill(p, p.typical_units);
                    return (
                      <tr key={p.id}>
                        {COLS.map(([k, , t]) => (
                          <td key={k}>
                            {t === 'text' ? (
                              <input
                                defaultValue={p.name}
                                maxLength={40}
                                onBlur={(e) =>
                                  e.target.value !== p.name && savePlan(p, 'name', e.target.value)
                                }
                                style={{ borderLeft: `4px solid ${PAL[i % PAL.length]}` }}
                              />
                            ) : (
                              <input
                                type="number"
                                step="any"
                                min="0"
                                defaultValue={p[k]}
                                onBlur={(e) =>
                                  +e.target.value !== p[k] && savePlan(p, k, e.target.value)
                                }
                              />
                            )}
                          </td>
                        ))}
                        <td>
                          <b>{usd(b.total)}</b>
                          <div className="note">
                            {usd(b.base)} + {usd(b.overage)}
                          </div>
                        </td>
                        <td className={b.pct < 0.6 ? 'badc' : ''}>{pct(b.pct)}</td>
                        <td>
                          <button
                            className="btn sm ghost"
                            onClick={() => delPlan(p)}
                            aria-label={`Delete ${p.name}`}
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn sm ghost" onClick={addPlan}>
                Add plan
              </button>
              <span className="sp" />
              <span className="note">
                Share of new customers totals {mp.reduce((x, p) => x + p.mix, 0)}% (used by the
                projection).
              </span>
            </div>
          </Card>
          <div className="grid g2" style={{ marginTop: 16 }}>
            <Card
              title="Monthly bill by usage"
              sub="What a customer pays on each plan as usage grows."
            >
              <Chart
                kind="line"
                labels={xs.map((x) => F.k(x))}
                series={mp.map((p, i) => ({
                  name: p.name,
                  color: PAL[i % PAL.length],
                  data: xs.map((x) => bill(p, x).total),
                }))}
                yFmt={(v) => F.k(v, 'USD')}
              />
            </Card>
            <Card title="Where customers should switch">
              {switches.length ? (
                <ul className="switches">
                  {switches.map(({ a, b, u }) => (
                    <li key={a.id}>
                      {u == null ? (
                        <>
                          <b>{b.name}</b> is never cheaper than <b>{a.name}</b>. Consider lowering
                          its price per unit or base fee.
                        </>
                      ) : u === 0 ? (
                        <>
                          <b>{b.name}</b> is always cheaper than <b>{a.name}</b>, so nobody should
                          pick {a.name}.
                        </>
                      ) : (
                        <>
                          From <b>{units(u)} units</b> a month, <b>{b.name}</b> is cheaper than{' '}
                          <b>{a.name}</b> ({usd(bill(a, u).total)} on {a.name}).
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="note">Add a second plan to see switch points.</p>
              )}
              <p className="note">
                A clean ladder has each switch point above the previous plan's included units, so
                customers upgrade as they grow instead of paying overage forever.
              </p>
            </Card>
          </div>
          {reprice ? (
            <Card
              title={`Reprice test: last month's customers on ${model.name}`}
              sub={`Each customer is put on the cheapest plan in this list for their actual usage, compared with what they paid under ${live?.name}.`}
              style={{ marginTop: 16 }}
            >
              <div className="grid g4" style={{ marginBottom: 12 }}>
                <Kpi
                  label="MRR last month"
                  value={usd(reprice.b.total)}
                  note={`${usd(reprice.b.total - reprice.a.total)} vs ${usd(reprice.a.total)} today`}
                  tone={reprice.b.total >= reprice.a.total ? 'ok' : 'bad'}
                />
                <Kpi
                  label="Revenue, full period"
                  value={usd(reprice.year[1])}
                  note={`${reprice.year[1] >= reprice.year[0] ? '+' : ''}${pct(reprice.year[1] / reprice.year[0] - 1, 1)} vs actual`}
                />
                <Kpi
                  label="Gross margin, full period"
                  value={usd(reprice.margin[1])}
                  note={`vs ${usd(reprice.margin[0])} actual`}
                />
                <Kpi
                  label="Customers paying more / less"
                  value={`${reprice.more} / ${reprice.less}`}
                  note="Those paying more are churn risks"
                  tone={reprice.more > reprice.less ? 'warn' : ''}
                />
              </div>
              <div className="tbl-wrap" style={{ maxHeight: 320 }}>
                <table>
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Pays today</th>
                      <th>Would pay</th>
                      <th>Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reprice.per.map(({ c, was, now }) => (
                      <tr key={c.id}>
                        <td>{c.name}</td>
                        <td>{usd(was)}</td>
                        <td>{usd(now)}</td>
                        <td className={now > was + 0.5 ? 'badc' : now < was - 0.5 ? 'good' : ''}>
                          {now - was >= 0 ? '+' : ''}
                          {usd(now - was)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="note">
                Assumes usage stays the same and every customer picks their cheapest plan. Real
                customers rarely re-optimise that fast.
              </p>
            </Card>
          ) : (
            model.is_live && (
              <p className="note" style={{ marginTop: 12 }}>
                This is the live price list. Select another list to test it against your real
                customers.
              </p>
            )
          )}
        </>
      )}
      <Modal
        open={!!modal}
        onClose={() => setModal(null)}
        title={modal?.kind === 'new' ? 'New price list' : 'Rename price list'}
      >
        {modal && (
          <form className="stack" onSubmit={submitModal}>
            <label className="f">Name</label>
            <input
              value={modal.name}
              maxLength={60}
              onChange={(e) => setModal({ ...modal, name: e.target.value })}
              required
              autoFocus
            />
            <label className="f">Notes</label>
            <input
              value={modal.notes}
              maxLength={500}
              onChange={(e) => setModal({ ...modal, notes: e.target.value })}
            />
            {modal.kind === 'new' && (
              <label className="row" style={{ gap: 8 }}>
                <input
                  type="checkbox"
                  style={{ width: 'auto' }}
                  checked={modal.copy}
                  onChange={(e) => setModal({ ...modal, copy: e.target.checked })}
                />{' '}
                Start from a copy of {model?.name}
              </label>
            )}
            {err && <div className="err">{err}</div>}
            <div className="row">
              <span className="sp" />
              <button className="btn">Save</button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
