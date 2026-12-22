'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Chart as C } from './charts.js';

export function AppShell({ app, user, nav = [], logout, resetDemo, children }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <>
      <header className="shell">
        <div className="shell-in">
          <Link href="/" className="shell-brand"><span className="app-mark">{app.icon}</span><span>{app.name}<small>{app.tagline}</small></span></Link>
          <button className="shell-burger" aria-label="Menu" onClick={() => setOpen(!open)}>☰</button>
          <nav className={'shell-nav' + (open ? ' open' : '')}>
            {nav.map((n) => {
              const on = n.href === '/' ? (path === '/' || (n.match || []).some((m) => path.startsWith(m))) : path.startsWith(n.href);
              return <Link key={n.href} href={n.href} className={on ? 'on' : ''} onClick={() => setOpen(false)}>{n.label}</Link>;
            })}
            {user && (
              <form action={logout} className="shell-user">
                <span title={user.email}>{user.is_demo ? 'Demo account' : user.name}</span>
                <button className="btn sm ghost">Sign out</button>
              </form>
            )}
          </nav>
        </div>
      </header>
      {user?.is_demo && (
        <div className="demo-bar"><div className="demo-in">
          <span>You're in the shared demo account. Anyone can see and change this data. <Link href="/login?mode=signup">Create your own account</Link> to keep your work private.</span>
          {resetDemo && <form action={resetDemo}><button className="btn sm">Reset demo data</button></form>}
        </div></div>
      )}
      <main className="wrap app">{children}</main>
      <footer className="foot"><div className="foot-in"><span>{app.name} · built by Tajé Thomas</span><span>{app.disclaimer || 'Sample records are fictional. Your own entries are saved to your account.'}</span></div></footer>
    </>
  );
}

export function PageHead({ title, sub, children }) {
  return (
    <div className="phead"><div><h1>{title}</h1>{sub && <p className="sub" style={{ margin: '4px 0 0' }}>{sub}</p>}</div><div className="btns">{children}</div></div>
  );
}
export const Card = ({ title, sub, right, children, className = '', style }) => (
  <section className={'card ' + className} style={style}>
    {(title || right) && <div className="row" style={{ marginBottom: sub ? 0 : 10 }}><div>{title && <h2>{title}</h2>}</div><span className="sp" />{right}</div>}
    {sub && <p className="sub">{sub}</p>}
    {children}
  </section>
);
// Counts a KPI's number up from zero the first time it appears. The server renders the final value.
function CountUp({ value }) {
  const [shown, setShown] = useState(value);
  const done = useRef(false);
  useEffect(() => {
    if (done.current || typeof value !== 'string' && typeof value !== 'number') { setShown(value); return; }
    done.current = true;
    const m = String(value).match(/^([^\d-]*)(-?[\d,]*\.?\d+)(.*)$/);
    if (!m || /\d/.test(m[3]) || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)) { setShown(value); return; }
    const [, pre, num, post] = m; const target = parseFloat(num.replace(/,/g, '')); const dp = (num.split('.')[1] || '').length; const commas = num.includes(',');
    const t0 = performance.now(), dur = 900; let raf;
    const tick = (t) => { const k = Math.max(0, Math.min(1, (t - t0) / dur)), e = 1 - Math.pow(1 - k, 3); const v = target * e;
      let s = v.toFixed(dp); if (commas) s = Number(s).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
      setShown(k < 1 ? pre + s + post : value); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [value]);
  return shown;
}
export const Kpi = ({ label, value, note, tone = '' }) => (
  <div className={'kpi ' + tone}><div className="l">{label}</div><div className="v">{typeof value === 'string' || typeof value === 'number' ? <CountUp value={value} /> : value}</div>{note != null && <div className="n">{note}</div>}</div>
);
export function Tabs({ tabs, value, onChange }) {
  return <div className="tabs" role="tablist">{tabs.map(([v, l]) => <button key={v} role="tab" aria-selected={value === v} className={'tab' + (value === v ? ' on' : '')} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
export function Seg({ options, value, onChange }) {
  return <div className="seg">{options.map(([v, l]) => <button type="button" key={v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
// Charts draw at the container's real width, so text stays the same size on wide and narrow cards.
export function Chart({ kind, ...o }) {
  const ref = useRef(null);
  const [w, setW] = useState(null);
  useEffect(() => {
    const el = ref.current; if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => { const cw = Math.round(e.contentRect.width); if (cw > 0) setW((p) => (p && Math.abs(p - cw) < 4 ? p : cw)); });
    ro.observe(el); return () => ro.disconnect();
  }, []);
  const opts = kind !== 'donut' && !o.w && w ? { ...o, w: Math.max(300, w) } : o;
  const html = C[kind](opts);
  return <div ref={ref} className="chart" dangerouslySetInnerHTML={{ __html: html }} />;
}
export function Range({ label, value, onChange, min, max, step = 1, fmt = (v) => v }) {
  return (<>
    <label className="f">{label} <span className="val">{fmt(value)}</span></label>
    <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} />
  </>);
}
export function Num({ label, value, onChange, step = 1, min, max, suffix }) {
  return (<>
    {label && <label className="f">{label}{suffix && <span className="note"> ({suffix})</span>}</label>}
    <input type="number" value={Number.isFinite(value) ? value : ''} step={step} min={min} max={max} onChange={(e) => onChange(e.target.value === '' ? 0 : +e.target.value)} />
  </>);
}
export function Empty({ title, children }) {
  return <div className="empty"><b>{title}</b><div>{children}</div></div>;
}
export function Modal({ open, onClose, title, children, wide }) {
  useEffect(() => { if (!open) return; const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal card' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="row" style={{ marginBottom: 12 }}><h2>{title}</h2><span className="sp" /><button className="btn sm ghost" onClick={onClose} aria-label="Close">✕</button></div>
        {children}
      </div>
    </div>
  );
}
// Debounced autosave: call save(value) 700 ms after the last change.
export function useAutosave(value, save, deps = []) {
  const [state, setState] = useState('saved');
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setState('saving');
    const t = setTimeout(async () => { try { await save(value); setState('saved'); } catch (e) { setState('error'); } }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(value), ...deps]);
  return state;
}
export const SaveState = ({ state }) => <span className={'save-state ' + state}>{state === 'saving' ? 'Saving…' : state === 'error' ? 'Not saved, check your connection' : '✓ Saved'}</span>;
