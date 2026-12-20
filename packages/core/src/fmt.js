export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const F = {
  n: (v, d = 0) => (isFinite(v) ? +v : 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }),
  m: (v, cur = 'USD', d = 0) => { const s = cur === 'JMD' ? 'J$' : 'US$'; return (v < 0 ? '-' : '') + s + F.n(Math.abs(v), d); },
  k: (v, cur) => { const a = Math.abs(v), s = cur ? (cur === 'JMD' ? 'J$' : 'US$') : '', sg = v < 0 ? '-' : ''; if (a >= 1e9) return sg + s + (a / 1e9).toFixed(a >= 1e10 ? 0 : 1) + 'B'; if (a >= 1e6) return sg + s + (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M'; if (a >= 1e3) return sg + s + (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'K'; return sg + s + Math.round(a); },
  p: (v, d = 1) => (isFinite(v) ? (v * 100).toFixed(d) : '0') + '%',
  d: (v) => (v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''),
  dt: (v) => (v ? new Date(v).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''),
};
export function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// Cells that start like a spreadsheet formula get a leading apostrophe so they open as text.
export function toCSV(rows) { return rows.map((r) => r.map((c) => { c = c == null ? '' : String(c); if (/^[=+@\t\r]/.test(c) || /^-[^0-9.]/.test(c)) c = "'" + c; return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(',')).join('\n'); }
export function download(name, text, type = 'text/plain') { const b = new Blob([text], { type }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
export async function api(url, opts = {}) {
  const method = opts.method || (opts.body ? 'POST' : 'GET'); const write = !['GET', 'HEAD'].includes(method);
  // Every write is sent as JSON (the server refuses anything else), even a DELETE with no body.
  const r = await fetch(url, { method, headers: write ? { 'content-type': 'application/json' } : {}, body: write ? JSON.stringify(opts.body ?? {}) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
  return j;
}
