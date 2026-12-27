'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PageHead, Card, Chart, Modal, Empty } from '@pillar/core/ui';
import { api, F, toCSV, download, signed } from '@pillar/core/fmt';
import { bill, cheapest } from '@/lib/pricing';
import { usd, units, pct, monthLabel, livePlans } from './util';
import { UsageTable } from './UsageTable';

/** @typedef {import('@/lib/types').Customer} Customer */
/** @typedef {import('@/lib/types').Usage} Usage */
/**
 * A customer being added (no id yet) or edited, as the form holds it.
 * @typedef {{ id?: number, name: string, segment: string, plan_id: number | '',
 *   start_month: string, cac: number | string, churned_on: string }} CustomerDraft
 */
/** @param {string} lastFull @returns {CustomerDraft} */
const blank = (lastFull) => ({
  name: '',
  segment: 'SMB',
  plan_id: '',
  start_month: lastFull,
  cac: 500,
  churned_on: '',
});
/** @param {{ data: import('@/lib/types').AllData }} props */
export default function Customers({ data }) {
  const router = useRouter();
  const [customers, setCustomers] = useState(data.customers);
  const [usage, setUsage] = useState(data.usage);
  const { plans } = livePlans(data);
  const planBy = Object.fromEntries(plans.map((p) => [p.id, p]));
  const [q, setQ] = useState('');
  const [fPlan, setFPlan] = useState('');
  const [status, setStatus] = useState('active');
  const [edit, setEdit] = useState(/** @type {CustomerDraft | null} */ (null));
  // The customer whose usage is open.
  const [open, setOpen] = useState(/** @type {number | null} */ (null));
  const [paste, setPaste] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [err, setErr] = useState('');
  const [uForm, setUForm] = useState(
    /** @type {{ month: string, units: number | string }} */ ({ month: data.lastFull, units: '' }),
  );
  const byCust = useMemo(() => {
    /** @type {Record<number, Usage[]>} */
    const m = {};
    for (const u of usage) (m[u.customer_id] ||= []).push(u);
    for (const k in m)
      m[/** @type {number} */ (/** @type {unknown} */ (k))].sort((a, b) =>
        a.month.localeCompare(b.month),
      );
    return m;
  }, [usage]);
  const rows = customers
    .map((c) => {
      const us = byCust[c.id] || [];
      const last = us[us.length - 1];
      const p = planBy[/** @type {number} */ (c.plan_id)];
      const b = p && last ? bill(p, last.units) : null;
      const prev = us[us.length - 2];
      return { c, us, last, p, b, trend: last && prev ? last.units / prev.units - 1 : null };
    })
    .filter(
      (r) =>
        (!q || r.c.name.toLowerCase().includes(q.toLowerCase())) &&
        (!fPlan || String(r.c.plan_id) === fPlan) &&
        (status === 'all' || (status === 'active' ? !r.c.churned_on : !!r.c.churned_on)),
    )
    .sort((a, b) => (b.b?.total || 0) - (a.b?.total || 0));
  /** @param {import('react').FormEvent} e */
  async function saveCust(e) {
    // The form is only on screen while a customer is being edited.
    const draft = /** @type {CustomerDraft} */ (edit);
    e.preventDefault();
    setErr('');
    try {
      const body = {
        ...edit,
        plan_id: draft.plan_id === '' ? null : draft.plan_id,
        churned_on: draft.churned_on || null,
      };
      const r = draft.id
        ? await api(`/api/customers/${draft.id}`, { method: 'PATCH', body })
        : await api('/api/customers', { body });
      setCustomers((cs) =>
        [...cs.filter((c) => c.id !== r.customer.id), r.customer].sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
      );
      setEdit(null);
      router.refresh();
    } catch (x) {
      setErr(/** @type {Error} */ (x).message);
    }
  }
  async function delCust() {
    // Delete is a button in the edit dialog.
    const cust = /** @type {CustomerDraft} */ (edit);
    if (!confirm(`Delete ${cust.name} and their usage history?`)) return;
    try {
      await api(`/api/customers/${cust.id}`, { method: 'DELETE', body: {} });
      setCustomers((cs) => cs.filter((c) => c.id !== cust.id));
      setUsage((us) => us.filter((u) => u.customer_id !== cust.id));
      setEdit(null);
    } catch (x) {
      setErr(/** @type {Error} */ (x).message);
    }
  }
  const merge = (/** @type {Usage[]} */ saved) =>
    setUsage((us) => {
      const key = (/** @type {Usage} */ u) => `${u.customer_id}|${u.month}`;
      const m = new Map(us.map((u) => [key(u), u]));
      saved.forEach((s) => m.set(key(s), s));
      return [...m.values()];
    });
  /** @param {import('react').FormEvent} e */
  async function addUsage(e) {
    e.preventDefault();
    setErr('');
    try {
      const r = await api('/api/usage', { body: { customer_id: open, ...uForm } });
      merge(r.saved);
      setUForm({ ...uForm, units: '' });
    } catch (x) {
      setErr(/** @type {Error} */ (x).message);
    }
  }
  /** @param {number} id */
  async function delUsage(id) {
    try {
      await api(`/api/usage/${id}`, { method: 'DELETE', body: {} });
      setUsage((us) => us.filter((u) => u.id !== id));
    } catch (x) {
      setErr(/** @type {Error} */ (x).message);
    }
  }
  async function doPaste() {
    setErr('');
    const lines = pasteText.trim().split(/\r?\n/).filter(Boolean);
    const hasHead = /customer|month/i.test(lines[0] || '');
    const body = (hasHead ? lines.slice(1) : lines).map((l) => {
      const c = l
        .split(/\t|,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
        .map((x) => x.trim().replace(/^"|"$/g, ''));
      return { customer: c[0], month: c[1], units: c[2] };
    });
    try {
      const r = await api('/api/usage', { body: { rows: body } });
      merge(r.saved);
      setPaste(false);
      setPasteText('');
    } catch (x) {
      setErr(/** @type {Error} */ (x).message);
    }
  }
  const oc = customers.find((c) => c.id === open);
  const ous = byCust[/** @type {number} */ (open)] || [];
  const op = oc && planBy[/** @type {number} */ (oc.plan_id)];
  const exportCsv = () =>
    download(
      'customers.csv',
      toCSV([
        [
          'customer',
          'segment',
          'plan',
          'start',
          'churned',
          'cac',
          'last_month',
          'units',
          'bill_usd',
          'margin_pct',
        ],
        ...rows.map((r) => [
          r.c.name,
          r.c.segment,
          r.p?.name || '',
          r.c.start_month,
          r.c.churned_on || '',
          r.c.cac,
          r.last?.month || '',
          r.last?.units ?? '',
          r.b?.total.toFixed(2) ?? '',
          r.b ? (r.b.pct * 100).toFixed(1) : '',
        ]),
      ]),
      'text/csv',
    );
  return (
    <>
      <PageHead
        title="Customers"
        sub="Accounts on the live price list and their monthly metered usage."
      >
        <button className="btn ghost" onClick={exportCsv}>
          Download CSV
        </button>
        <button className="btn ghost" onClick={() => setPaste(true)}>
          Paste usage
        </button>
        <button
          className="btn"
          onClick={() => {
            setErr('');
            setEdit({ ...blank(data.lastFull), plan_id: plans[0]?.id ?? '' });
          }}
        >
          Add customer
        </button>
      </PageHead>
      <Card>
        <div className="grid g4 filters">
          <input placeholder="Search customers" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={fPlan} onChange={(e) => setFPlan(e.target.value)}>
            <option value="">All plans</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="active">Active</option>
            <option value="churned">Churned</option>
            <option value="all">All</option>
          </select>
          <span className="note" style={{ alignSelf: 'center' }}>
            {rows.length} shown
          </span>
        </div>
        {rows.length ? (
          <div className="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Plan</th>
                  <th>Latest month</th>
                  <th>Units</th>
                  <th>Change</th>
                  <th>Bill</th>
                  <th>Margin</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ c, last, p, b, trend }) => (
                  <tr
                    key={c.id}
                    className="clickable"
                    onClick={() => {
                      setErr('');
                      setOpen(c.id);
                    }}
                  >
                    <td>
                      <b>{c.name}</b>
                      <div className="note">
                        {c.segment}
                        {c.churned_on ? ` · churned ${monthLabel(c.churned_on)}` : ''}
                      </div>
                    </td>
                    <td>{p?.name || <span className="tag warn">No plan</span>}</td>
                    <td>{last ? monthLabel(last.month) : '—'}</td>
                    <td>{units(last?.units)}</td>
                    <td
                      className={
                        trend == null ? '' : Math.round(trend * 100) >= 0 ? 'good' : 'badc'
                      }
                    >
                      {trend == null ? '' : `${signed(trend * 100, 0)}%`}
                    </td>
                    <td>{b ? <b>{usd(b.total)}</b> : '—'}</td>
                    <td>{b ? pct(b.pct) : ''}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <button
                        className="btn sm ghost"
                        onClick={() => {
                          setErr('');
                          setEdit({
                            ...c,
                            plan_id: c.plan_id ?? '',
                            churned_on: c.churned_on || '',
                          });
                        }}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="No customers match" />
        )}
      </Card>
      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.id ? `Edit ${edit.name}` : 'Add customer'}
      >
        {edit && (
          <form className="stack" onSubmit={saveCust}>
            <label className="f">Name</label>
            <input
              value={edit.name}
              maxLength={80}
              required
              autoFocus
              onChange={(e) => setEdit({ ...edit, name: e.target.value })}
            />
            <div className="grid g2">
              <div className="stack">
                <label className="f">Segment</label>
                <select
                  value={edit.segment}
                  onChange={(e) => setEdit({ ...edit, segment: e.target.value })}
                >
                  {['SMB', 'Mid-market', 'Enterprise', 'Startup', 'Public sector'].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="stack">
                <label className="f">Plan</label>
                <select
                  value={edit.plan_id}
                  onChange={(e) =>
                    setEdit({ ...edit, plan_id: e.target.value === '' ? '' : +e.target.value })
                  }
                >
                  <option value="">No plan</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="stack">
                <label className="f">Start month</label>
                <input
                  type="month"
                  value={edit.start_month}
                  onChange={(e) => setEdit({ ...edit, start_month: e.target.value })}
                  required
                />
              </div>
              <div className="stack">
                <label className="f">Cost to acquire (US$)</label>
                <input
                  type="number"
                  min="0"
                  value={edit.cac}
                  onChange={(e) => setEdit({ ...edit, cac: e.target.value })}
                />
              </div>
              <div className="stack">
                <label className="f">Churned in (leave empty if active)</label>
                <input
                  type="month"
                  value={edit.churned_on}
                  onChange={(e) => setEdit({ ...edit, churned_on: e.target.value })}
                />
              </div>
            </div>
            {err && <div className="err">{err}</div>}
            <div className="row">
              {edit.id && (
                <button type="button" className="btn ghost" onClick={delCust}>
                  Delete
                </button>
              )}
              <span className="sp" />
              <button className="btn">Save</button>
            </div>
          </form>
        )}
      </Modal>
      <Modal open={!!oc} onClose={() => setOpen(null)} title={oc?.name || ''} wide>
        {oc && (
          <div className="stack">
            <div className="note">
              {oc.segment} · on {op?.name || 'no plan'} since {monthLabel(oc.start_month)} · CAC{' '}
              {usd(+oc.cac)}
              {oc.churned_on ? ` · churned ${monthLabel(oc.churned_on)}` : ''}
            </div>
            {ous.length > 0 && op && (
              <Chart
                kind="bar"
                h={200}
                labels={ous.map((u) => monthLabel(u.month))}
                stacks={[
                  {
                    name: 'Base fee',
                    color: '#0f766e',
                    data: ous.map((u) => bill(op, u.units).base),
                  },
                  {
                    name: 'Usage',
                    color: '#5eead4',
                    data: ous.map((u) => bill(op, u.units).overage),
                  },
                ]}
                yFmt={(v) => F.k(v, 'USD')}
              />
            )}
            {ous.length > 0 &&
              op &&
              (() => {
                const u = ous[ous.length - 1];
                const b = bill(op, u.units);
                // The customer has a live plan here, so the live list has at least one.
                const best =
                  /** @type {NonNullable<ReturnType<typeof cheapest<import('@/lib/types').Plan>>>} */ (
                    cheapest(plans, u.units)
                  );
                const tot = ous.reduce((x, z) => x + bill(op, z.units).margin, 0);
                return (
                  <div className="invoice">
                    <b>Invoice preview, {monthLabel(u.month)}</b>
                    <div>
                      {op.name} base fee <span>{usd(b.base, 2)}</span>
                    </div>
                    <div>
                      {units(b.overUnits)} extra units × {usd(op.overage, 3)}{' '}
                      <span>{usd(b.overage, 2)}</span>
                    </div>
                    <div className="tot">
                      Total <span>{usd(b.total, 2)}</span>
                    </div>
                    <div className="note">
                      Cost to serve {usd(b.cost, 2)}, margin {pct(b.pct)}. Margin to date {usd(tot)}
                      {+oc.cac
                        ? `, ${tot >= +oc.cac ? 'has paid back' : `${pct(tot / +oc.cac)} of the way to paying back`} its ${usd(+oc.cac)} CAC`
                        : ''}
                      .
                      {best.p.id !== op.id
                        ? ` ${best.p.name} would cost them ${usd(best.b.total, 2)}.`
                        : ''}
                    </div>
                  </div>
                );
              })()}
            <form className="row" onSubmit={addUsage} style={{ gap: 8, alignItems: 'end' }}>
              <div className="stack">
                <label className="f">Month</label>
                <input
                  type="month"
                  value={uForm.month}
                  onChange={(e) => setUForm({ ...uForm, month: e.target.value })}
                  required
                />
              </div>
              <div className="stack">
                <label className="f">Units used</label>
                <input
                  type="number"
                  min="0"
                  value={uForm.units}
                  onChange={(e) => setUForm({ ...uForm, units: e.target.value })}
                  required
                />
              </div>
              <button className="btn">Save month</button>
            </form>
            {err && <div className="err">{err}</div>}
            <UsageTable usage={ous} plan={op} onDelete={delUsage} />
          </div>
        )}
      </Modal>
      <Modal open={paste} onClose={() => setPaste(false)} title="Paste monthly usage" wide>
        <p className="note">
          One row per customer per month: customer name, month (YYYY-MM), units. Comma or tab
          separated, header optional. Existing months are replaced.
        </p>
        <textarea
          rows={10}
          className="mono"
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          placeholder={'customer,month,units\nBlue Mahoe Logistics,2026-11,18250'}
        />
        {err && <div className="err">{err}</div>}
        <div className="row" style={{ marginTop: 10 }}>
          <span className="sp" />
          <button className="btn" onClick={doPaste}>
            Import
          </button>
        </div>
      </Modal>
    </>
  );
}
