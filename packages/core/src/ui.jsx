'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { Chart as C } from './charts.js';
import { withKeepalive } from './fmt.js';

export function AppShell({ app, user, nav = [], logout, resetDemo, children }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <AutoLabels />
      <header className="shell">
        <div className="shell-in">
          <Link href="/" className="shell-brand">
            <span className="app-mark">{app.icon}</span>
            <span>
              {app.name}
              <small>{app.tagline}</small>
            </span>
          </Link>
          <button
            className="shell-burger"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="shell-nav"
            onClick={() => setOpen(!open)}
          >
            {open ? '✕' : '☰'}
          </button>
          <nav id="shell-nav" aria-label="Main" className={'shell-nav' + (open ? ' open' : '')}>
            {nav.map((n) => {
              const on =
                n.href === '/'
                  ? path === '/' || (n.match || []).some((m) => path.startsWith(m))
                  : path.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={on ? 'on' : ''}
                  aria-current={on ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                >
                  {n.label}
                </Link>
              );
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
        <div className="demo-bar" role="note">
          <div className="demo-in">
            <span>
              You're in the shared demo account. Anyone can see and change this data.{' '}
              <Link href="/login?mode=signup">Create your own account</Link> to keep your work
              private.
            </span>
            {resetDemo && (
              <form action={resetDemo}>
                <button className="btn sm">Reset demo data</button>
              </form>
            )}
          </div>
        </div>
      )}
      <main className="wrap app" id="main" tabIndex={-1}>
        {children}
      </main>
      <footer className="foot">
        <div className="foot-in">
          <span>{app.name} · built by Tajé Thomas</span>
          <span>
            {app.disclaimer ||
              'Sample records are fictional. Your own entries are saved to your account.'}
          </span>
        </div>
      </footer>
    </>
  );
}

export function PageHead({ title, sub, children }) {
  return (
    <div className="phead">
      <div>
        <h1>{title}</h1>
        {sub && (
          <p className="sub" style={{ margin: '4px 0 0' }}>
            {sub}
          </p>
        )}
      </div>
      <div className="btns">{children}</div>
    </div>
  );
}
export const Card = ({ title, sub, right, children, className = '', style }) => (
  <section className={'card ' + className} style={style}>
    {(title || right) && (
      <div className="row" style={{ marginBottom: sub ? 0 : 10 }}>
        <div>{title && <h2>{title}</h2>}</div>
        <span className="sp" />
        {right}
      </div>
    )}
    {sub && <p className="sub">{sub}</p>}
    {children}
  </section>
);
// Counts a KPI's number up from zero when it appears after the page has loaded (moving between pages
// or tabs). On the first load the server's final figure stays put: no jump down to zero and back.
let booted = false;
const KPI_NUM = /^([^\d-]*)(-?[\d,]*\.?\d+)(.*)$/;
function countParts(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const m = String(value).match(KPI_NUM);
  if (!m || /\d/.test(m[3])) return null;
  const [, pre, num, post] = m;
  const target = parseFloat(num.replace(/,/g, ''));
  if (!Number.isFinite(target) || target === 0) return null;
  return { pre, post, target, dp: (num.split('.')[1] || '').length, commas: num.includes(',') };
}
const showAt = (c, v) => {
  let s = v.toFixed(c.dp);
  if (c.commas)
    s = Number(s).toLocaleString('en-US', {
      minimumFractionDigits: c.dp,
      maximumFractionDigits: c.dp,
    });
  return c.pre + s + c.post;
};
const reduced = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function CountUp({ value }) {
  const [shown, setShown] = useState(() => {
    const c = booted && !reduced() ? countParts(value) : null;
    return c ? showAt(c, 0) : value;
  });
  const done = useRef(false);
  useEffect(() => {
    if (!booted)
      setTimeout(() => {
        booted = true;
      }, 0);
    if (done.current || shown === value) {
      done.current = true;
      setShown(value);
      return;
    }
    done.current = true;
    const c = countParts(value);
    if (!c) {
      setShown(value);
      return;
    }
    const t0 = performance.now(),
      dur = 800;
    let raf;
    const tick = (t) => {
      const k = Math.max(0, Math.min(1, (t - t0) / dur)),
        e = 1 - Math.pow(1 - k, 3);
      setShown(k < 1 ? showAt(c, c.target * e) : value);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      setShown(value);
    };
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  // Screen readers hear the final figure once, never the numbers flying past.
  if (shown === value) return value;
  return (
    <>
      <span aria-hidden="true">{shown}</span>
      <span className="sr-only">{value}</span>
    </>
  );
}
export const Kpi = ({ label, value, note, tone = '' }) => (
  <div className={'kpi ' + tone}>
    <div className="l">{label}</div>
    <div className="v">
      {typeof value === 'string' || typeof value === 'number' ? <CountUp value={value} /> : value}
    </div>
    {note != null && <div className="n">{note}</div>}
  </div>
);
export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map(([v, l]) => (
        <button
          type="button"
          key={v}
          role="tab"
          aria-selected={value === v}
          className={'tab' + (value === v ? ' on' : '')}
          onClick={() => onChange(v)}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
export function Seg({ options, value, onChange }) {
  return (
    <div className="seg">
      {options.map(([v, l]) => (
        <button
          type="button"
          key={v}
          aria-pressed={value === v}
          className={value === v ? 'on' : ''}
          onClick={() => onChange(v)}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
// Charts draw at the container's real width, so text stays the same size on wide and narrow cards.
export function Chart({ kind, ...o }) {
  const ref = useRef(null);
  const [w, setW] = useState(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => {
      const cw = Math.round(e.contentRect.width);
      if (cw > 0) setW((p) => (p && Math.abs(p - cw) < 4 ? p : cw));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const opts = kind !== 'donut' && !o.w && w ? { ...o, w: Math.max(300, w) } : o;
  const html = C[kind](opts);
  // Name the chart after its card so screen readers say what it shows, not just "Bar chart".
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const svg = el.querySelector('svg');
    if (!svg) return;
    const t = o.title || el.closest('.card')?.querySelector('h2')?.textContent;
    svg.setAttribute('role', 'img');
    if (t) svg.setAttribute('aria-label', `Chart: ${t}`);
  });
  return <div ref={ref} className="chart" dangerouslySetInnerHTML={{ __html: html }} />;
}
export function Range({ label, value, onChange, min, max, step = 1, fmt = (v) => v }) {
  const id = useId();
  return (
    <>
      <label className="f" htmlFor={id}>
        {label} <span className="val">{fmt(value)}</span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={String(fmt(value))}
        onChange={(e) => onChange(+e.target.value)}
      />
    </>
  );
}
export function Num({ label, value, onChange, step = 1, min, max, suffix }) {
  const id = useId();
  return (
    <>
      {label && (
        <label className="f" htmlFor={id}>
          {label}
          {suffix && <span className="note"> ({suffix})</span>}
        </label>
      )}
      <input
        id={id}
        inputMode="decimal"
        type="number"
        value={Number.isFinite(value) ? value : ''}
        step={step}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value === '' ? 0 : +e.target.value)}
      />
    </>
  );
}
export function Empty({ title, children }) {
  return (
    <div className="empty" role="status">
      <b>{title}</b>
      <div>{children}</div>
    </div>
  );
}
export function Modal({ open, onClose, title, children, wide }) {
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement;
    const k = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && box.current) {
        // keep keyboard focus inside the dialog
        const f = [
          ...box.current.querySelectorAll(
            'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])',
          ),
        ];
        if (!f.length) return;
        const first = f[0],
          last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', k);
    requestAnimationFrame(() => {
      const el =
        box.current?.querySelector(
          '[autofocus],input:not([type=hidden]),select,textarea,button.p',
        ) || box.current;
      el?.focus?.();
    });
    return () => {
      window.removeEventListener('keydown', k);
      before?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={box}
        tabIndex={-1}
        className={'modal card' + (wide ? ' wide' : '')}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="row" style={{ marginBottom: 12 }}>
          <h2>{title}</h2>
          <span className="sp" />
          <button
            type="button"
            className="btn sm ghost"
            onClick={onClose}
            aria-label="Close dialog"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
// Debounced autosave: call save(value) 700 ms after the last change. Saves run one after another,
// and a change that is still waiting is sent at once when the page is hidden or closed, or when the
// screen unmounts (moving to another page), so a quick exit never loses it.
// opts.delay sets the wait; set opts.quick.current = true just before a change to save it with no wait
// (for clicks, radios and selects).
export function useAutosave(value, save, deps = [], opts = {}) {
  const [state, setState] = useState('saved');
  const first = useRef(true),
    pending = useRef(null),
    timer = useRef(null),
    chain = useRef(Promise.resolve()),
    alive = useRef(true),
    seq = useRef(0);
  const depsKey = JSON.stringify(deps);
  const run = (job, keep) => {
    if (!job) return;
    if (pending.current === job) pending.current = null;
    if (!pending.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const my = ++seq.current;
    // Unload saves go out at once with keepalive so the browser finishes them after the page is gone.
    const p = keep
      ? Promise.resolve(withKeepalive(() => job.save(job.v)))
      : chain.current.then(() => job.save(job.v));
    chain.current = p.catch(() => {});
    p.then(
      () => {
        if (alive.current && my === seq.current && !pending.current) setState('saved');
      },
      () => {
        if (alive.current) setState('error');
      },
    );
  };
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    // Switching to another record: send the old record's waiting change before scheduling the new one.
    if (pending.current && pending.current.depsKey !== depsKey) run(pending.current);
    setState('saving');
    const job = { v: value, save, depsKey };
    pending.current = job;
    const quick = opts.quick?.current;
    if (opts.quick) opts.quick.current = false;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => run(pending.current), quick ? 0 : (opts.delay ?? 700));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(value), ...deps]);
  useEffect(() => {
    alive.current = true;
    const flush = () => {
      if (pending.current) run(pending.current, true);
    };
    const vis = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', vis);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', vis);
      flush();
      alive.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return state;
}
export const SaveState = ({ state }) => (
  <span role="status" aria-live="polite" className={'save-state ' + state}>
    {state === 'saving'
      ? 'Saving…'
      : state === 'error'
        ? 'Not saved, check your connection'
        : '✓ Saved'}
  </span>
);

// Links each "label + field" pair, and names fields inside tables from their column and row,
// so every input has an accessible name without touching each screen.
export function AutoLabels() {
  useEffect(() => {
    let n = 0;
    const ctl = 'input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea';
    const named = (el) =>
      el.getAttribute('aria-label') ||
      el.getAttribute('aria-labelledby') ||
      (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) ||
      el.closest('label');
    const run = () => {
      document.querySelectorAll('label:not([for])').forEach((lb) => {
        if (lb.querySelector(ctl)) return;
        let el = lb.nextElementSibling;
        if (el && !el.matches(ctl)) el = el.matches('.row,.seg,div') ? el.querySelector(ctl) : null;
        if (!el || named(el)) return;
        if (!el.id) el.id = `f-auto-${++n}`;
        lb.htmlFor = el.id;
      });
      document.querySelectorAll(ctl).forEach((el) => {
        if (named(el)) return;
        const td = el.closest('td,th');
        if (td) {
          const tr = td.parentElement,
            table = td.closest('table');
          const col = [...tr.children].indexOf(td);
          const th = table?.querySelector('thead tr')?.children[col];
          // Join a header's parts with spaces so "Base fee / mo" and "US$" read as two words.
          const head = th
            ? [...th.childNodes]
                .map((c) => c.textContent.trim())
                .filter(Boolean)
                .join(' ')
            : '';
          const first = tr.children[0];
          const rowName =
            first && first !== td
              ? (first.querySelector('input,select')?.value || first.textContent || '').trim()
              : `row ${[...tr.parentElement.children].indexOf(tr) + 1}`;
          const label = [head, rowName].filter(Boolean).join(', ');
          if (label) {
            el.setAttribute('aria-label', label);
            return;
          }
        }
        if (el.placeholder) el.setAttribute('aria-label', el.placeholder);
        else if (el.title) el.setAttribute('aria-label', el.title);
      });
      document.querySelectorAll('button').forEach((b) => {
        if (!b.getAttribute('aria-label') && b.title && /^[^\w]*$/.test(b.textContent.trim()))
          b.setAttribute('aria-label', b.title);
      });
    };
    run();
    let t;
    const mo = new MutationObserver(() => {
      clearTimeout(t);
      t = setTimeout(run, 60);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      clearTimeout(t);
    };
  }, []);
  return null;
}
