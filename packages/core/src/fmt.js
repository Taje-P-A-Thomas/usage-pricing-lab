export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
// Rounds first, so a tiny negative like -0.004 prints as 0, never "-0".
const r0 = (v, d) => {
  const x = +(+v).toFixed(d);
  return x === 0 ? 0 : x;
};
// toFixed that never prints "-0" or "-0.0"; signed() adds "+" to values that round above zero.
export const fix = (v, d = 0) => {
  const s = (isFinite(v) ? +v : 0).toFixed(d);
  return /^-0(\.0+)?$/.test(s) ? s.slice(1) : s;
};
export const signed = (v, d = 0) => {
  const s = fix(v, d);
  return (+s > 0 ? '+' : '') + s;
};
// "a" or "an" before a number as it is read aloud: an 8%, an 11.5%, an 18, an 80; a 1.5%, a 110.
export const article = (num) => {
  const t = String(num).replace(/^[^\d]*/, '');
  const i = t.split('.')[0].replace(/,/g, '');
  if (/^8/.test(i)) return 'an';
  if (/^1[18]/.test(i) && i.length % 3 === 2) return 'an';
  return 'a';
};
// Newer browsers print September as "Sept" in British-style dates; use "Sep" like every other month.
export const noSept = (s) => String(s).replace(/\bSept\b/g, 'Sep');
export const F = {
  n: (v, d = 0) =>
    (isFinite(v) ? r0(v, d) : 0).toLocaleString('en-US', {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    }),
  m: (v, cur = 'USD', d = 0) => {
    const s = cur === 'JMD' ? 'J$' : 'US$';
    const x = isFinite(v) ? r0(v, d) : 0;
    return (x < 0 ? '-' : '') + s + F.n(Math.abs(x), d);
  },
  k: (v, cur) => {
    v = isFinite(v) ? +v : 0;
    const a = Math.abs(v),
      s = cur ? (cur === 'JMD' ? 'J$' : 'US$') : '';
    let t;
    if (a >= 1e9) t = (a / 1e9).toFixed(a >= 1e10 ? 0 : 1) + 'B';
    else if (a >= 1e6) t = (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M';
    else if (a >= 1e3) t = (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'K';
    else t = String(Math.round(a));
    return (v < 0 && t !== '0' ? '-' : '') + s + t;
  },
  p: (v, d = 1) => (isFinite(v) ? r0(v * 100, d).toFixed(d) : '0') + '%',
  d: (v) =>
    v
      ? noSept(
          new Date(v).toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          }),
        )
      : '',
  dt: (v) =>
    v
      ? noSept(
          new Date(v).toLocaleString('en-GB', {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          }),
        )
      : '',
};
export function rng(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Cells that start like a spreadsheet formula get a leading apostrophe so they open as text.
export function toCSV(rows) {
  return rows
    .map((r) =>
      r
        .map((c) => {
          c = c == null ? '' : String(c);
          if (/^[=+@\t\r]/.test(c) || /^-[^0-9.]/.test(c)) c = "'" + c;
          return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
        })
        .join(','),
    )
    .join('\n');
}
export function download(name, text, type = 'text/plain') {
  const b = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}
// Requests started inside withKeepalive(fn) use fetch's keepalive, so they still reach the server
// when the page is closing. fn must call api() before its first await.
let KEEP = false;
export function withKeepalive(fn) {
  KEEP = true;
  try {
    return fn();
  } finally {
    KEEP = false;
  }
}
export async function api(url, opts = {}) {
  const method = opts.method || (opts.body ? 'POST' : 'GET');
  const write = !['GET', 'HEAD'].includes(method);
  // Every write is sent as JSON (the server refuses anything else), even a DELETE with no body.
  const body = write ? JSON.stringify(opts.body ?? {}) : undefined;
  // Browsers cap keepalive bodies at 64 KB; a larger one is sent as a normal request.
  const keepalive = KEEP && (!body || body.length < 60000);
  const r = await fetch(url, {
    method,
    headers: write ? { 'content-type': 'application/json' } : {},
    body,
    keepalive,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
  return j;
}
