import { esc, F } from './fmt.js';
// SVG chart builders. Each returns an HTML string.
function niceMax(v) {
  if (v <= 0) return 1;
  const e = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
}
// The smallest 1, 2 or 5 x 10^n step that is at least raw.
function niceStep(raw) {
  if (!(raw > 0)) return 1;
  const e = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / e;
  return (f <= 1 + 1e-9 ? 1 : f <= 2 + 1e-9 ? 2 : f <= 5 + 1e-9 ? 5 : 10) * e;
}
// Evenly spaced axis ticks on "nice" steps (1/2/5 x 10^n). The range widens to whole steps, and if the
// formatter would print two ticks the same (say 0.5 and 1 both as "1"), a coarser step is used.
// Returns { y0, y1, ticks }.
export function axisTicks(mn, mx, fmt, opt = {}) {
  if (!isFinite(mn) || !isFinite(mx)) {
    mn = 0;
    mx = 1;
  }
  if (opt.zero !== false) {
    mn = Math.min(0, mn);
    mx = Math.max(0, mx);
  }
  if (mn === mx) {
    mx = mn + 1;
  }
  let step = niceStep((mx - mn) / (opt.n || 4)),
    out = null;
  for (let k = 0; k < 8; k++) {
    const lo = Math.floor(mn / step + 1e-9) * step,
      hi = Math.ceil(mx / step - 1e-9) * step;
    const ticks = [];
    for (let i = 0; lo + i * step <= hi + step * 1e-6; i++) {
      ticks.push(+(lo + i * step).toPrecision(12) || 0);
    }
    out = { y0: ticks[0], y1: ticks[ticks.length - 1], ticks, step };
    const labels = ticks.map((t) => fmt(t, step));
    if (new Set(labels).size === labels.length) return out;
    step = niceStep(step * 1.5);
  }
  return out;
}
// Default value label: whole numbers as 1.2K / 3M, small steps with the decimals they need.
const autoFmt = (v, step) => {
  if (step && step < 1 && Math.abs(v) < 1000) {
    const d = Math.min(4, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)));
    return F.n(v, d);
  }
  return F.k(v).replace(/\.0(?=[KMB]$)/, '');
};
export const Chart = {
  line(o) {
    const W = o.w || 640,
      H = o.h || 260,
      P = { l: o.pl || 56, r: 16, t: 14, b: 28 };
    const S = o.series;
    let all = S.flatMap((s) => s.data).concat(o.refLines ? o.refLines.map((r) => r.v) : []);
    const yf = o.yFmt || ((v) => F.k(v));
    const af = o.yFmt ? (v) => o.yFmt(v) : autoFmt;
    const lo = o.yMin != null ? o.yMin : Math.min(...all),
      hi = o.yMax != null ? o.yMax : Math.max(...all);
    const ax = axisTicks(lo, hi, af, { zero: o.yMin == null });
    const y0 = ax.y0,
      y1 = ax.y1;
    const n = o.labels.length;
    const X = (i) => P.l + (n < 2 ? 0 : (i * (W - P.l - P.r)) / (n - 1)),
      Y = (v) => P.t + (H - P.t - P.b) * (1 - (v - y0) / (y1 - y0));
    let g = '';
    ax.ticks.forEach((v) => {
      g += `<line class="gl" x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${P.l - 6}" y="${Y(v) + 4}" text-anchor="end">${esc(af(v, ax.step))}</text>`;
    });
    const lw = Math.max(1, ...o.labels.map((l) => String(l).length)) * 6.4 + 12;
    const fitN = Math.max(2, Math.floor((W - P.l - P.r) / lw) + 1);
    const step = Math.ceil(n / Math.min(o.maxTicks || 8, fitN));
    o.labels.forEach((l, i) => {
      if (i % step === 0 || i === n - 1)
        g += `<text class="ax" x="${X(i)}" y="${H - 8}" text-anchor="middle">${esc(l)}</text>`;
    });
    if (y0 < 0)
      g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(0)}" y2="${Y(0)}" stroke="#9aa3b5" stroke-width="1"/>`;
    (o.refLines || []).forEach((r) => {
      g +=
        `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(r.v)}" y2="${Y(r.v)}" stroke="${r.color || '#dc2626'}" ` +
        `stroke-dasharray="5 4" stroke-width="1.5"/><text class="ax" x="${W - P.r}" y="${Y(r.v) - 5}" ` +
        `text-anchor="end" style="fill:${r.color || '#dc2626'}">${esc(r.label || '')}</text>`;
    });
    S.forEach((s) => {
      const pts = s.data.map((v, i) => [X(i), Y(v)]);
      if (s.area) {
        g += `<path class="ar" d="M${pts.map((p) => p.join(',')).join('L')}L${X(n - 1)},${Y(Math.max(y0, 0))}L${X(0)},${Y(Math.max(y0, 0))}Z" fill="${s.color}" opacity=".12"/>`;
      }
      g +=
        `<path ${s.dash ? '' : 'class="ln" pathLength="3000"'} d="M${pts.map((p) => p.join(',')).join('L')}" ` +
        `fill="none" stroke="${s.color}" stroke-width="${s.w || 2.5}" ${s.dash ? 'stroke-dasharray="6 5"' : ''} ` +
        `stroke-linejoin="round" stroke-linecap="round"/>`;
      if (n <= 40)
        pts.forEach((p, i) => {
          g += `<circle cx="${p[0]}" cy="${p[1]}" r="${n > 20 ? 2 : 3}" fill="${s.color}"><title>${esc(s.name + ' · ' + o.labels[i] + ': ' + yf(s.data[i]))}</title></circle>`;
        });
    });
    return (
      `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title || 'Line chart')}">${g}</svg>` +
      (o.legend !== false
        ? `<div class="legend">${S.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`
        : '')
    );
  },
  bar(o) {
    const W = o.w || 640,
      H = o.h || 260,
      P = { l: o.pl || 56, r: 12, t: 14, b: o.pb || 30 };
    const st = o.stacks || [{ name: '', color: o.color || 'var(--brand)', data: o.values }];
    const n = o.labels.length;
    const tot = o.labels.map((_, i) => st.reduce((a, s) => a + Math.max(0, s.data[i]), 0));
    const neg = o.labels.map((_, i) => st.reduce((a, s) => a + Math.min(0, s.data[i]), 0));
    const yf = o.yFmt || ((v) => F.k(v));
    const af = o.yFmt ? (v) => o.yFmt(v) : autoFmt;
    const ax = axisTicks(Math.min(...neg), Math.max(...tot), af);
    const y0 = ax.y0,
      y1 = ax.y1;
    const Y = (v) => P.t + (H - P.t - P.b) * (1 - (v - y0) / (y1 - y0));
    const bw = (W - P.l - P.r) / n;
    let g = '';
    ax.ticks.forEach((v) => {
      g += `<line class="gl" x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${P.l - 6}" y="${Y(v) + 4}" text-anchor="end">${esc(af(v, ax.step))}</text>`;
    });
    let lastX = -1e9;
    const lw = Math.max(1, ...o.labels.map((l) => String(l ?? '').length)) * 6.4 + 10;
    o.labels.forEach((l, i) => {
      let up = 0,
        dn = 0;
      const tl = o.tips ? o.tips[i] : l;
      const x = P.l + i * bw + bw * 0.18,
        w = bw * 0.64;
      st.forEach((s) => {
        const v = s.data[i];
        const c = o.colors && !o.stacks ? o.colors[i] : s.color;
        if (v >= 0) {
          g +=
            `<rect class="bar-r" style="animation-delay:${(i * 0.04).toFixed(2)}s" x="${x}" y="${Y(up + v)}" ` +
            `width="${w}" height="${Math.max(0, Y(up) - Y(up + v))}" rx="3" fill="${c}"><title>${esc((s.name ? s.name + ' · ' : '') + tl + ': ' + yf(v))}</title></rect>`;
          up += v;
        } else {
          g +=
            `<rect x="${x}" y="${Y(dn)}" width="${w}" height="${Math.max(0, Y(dn + v) - Y(dn))}" ` +
            `rx="3" fill="${c}"><title>${esc((s.name ? s.name + ' · ' : '') + tl + ': ' + yf(v))}</title></rect>`;
          dn += v;
        }
      });
      if (o.showVals)
        g += `<text class="ax" x="${x + w / 2}" y="${Y(up) - 5}" text-anchor="middle" style="fill:var(--ink-2);font-weight:600">${esc(yf(tot[i]))}</text>`;
      if (l !== '' && l != null && x + w / 2 - lastX >= lw) {
        g += `<text class="ax" x="${x + w / 2}" y="${H - 10}" text-anchor="middle">${esc(l)}</text>`;
        lastX = x + w / 2;
      }
    });
    if (y0 < 0)
      g += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(0)}" y2="${Y(0)}" stroke="#9aa3b5"/>`;
    return (
      `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title || 'Bar chart')}">${g}</svg>` +
      (o.stacks && o.legend !== false
        ? `<div class="legend">${st.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`
        : '')
    );
  },
  hbar(o) {
    const rows = o.labels.length,
      rh = o.rh || 34,
      W = o.w || 640,
      L = o.pl || 150,
      H = rows * rh + 8;
    const st = o.stacks || [{ name: '', color: o.color || 'var(--brand)', data: o.values }];
    const tot = o.labels.map((_, i) => st.reduce((a, s) => a + Math.max(0, s.data[i]), 0));
    const mx = niceMax(Math.max(...tot, 1e-9));
    const xf = o.xFmt || ((v) => F.k(v));
    const X = (v) => ((W - L - 80) * v) / mx;
    let g = '';
    o.labels.forEach((l, i) => {
      const y = i * rh + 4;
      let x = L;
      g += `<text class="ax" x="${L - 8}" y="${y + rh / 2 + 1}" text-anchor="end" style="fill:var(--ink-2);font-size:12px">${esc(l)}</text>`;
      st.forEach((s) => {
        const w = X(Math.max(0, s.data[i]));
        const c = o.colors && !o.stacks ? o.colors[i] : s.color;
        g +=
          `<rect class="hbar-r" style="animation-delay:${(i * 0.05).toFixed(2)}s" x="${x}" ` +
          `y="${y + 6}" width="${w}" height="${rh - 14}" rx="4" fill="${c}"><title>${esc((s.name ? s.name + ' · ' : '') + l + ': ' + xf(s.data[i]))}</title></rect>`;
        x += w;
      });
      g += `<text class="ax" x="${x + 6}" y="${y + rh / 2 + 1}" style="fill:var(--ink);font-weight:600;font-size:12px">${esc(o.valFmt ? o.valFmt(i) : xf(tot[i]))}</text>`;
    });
    return (
      `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title || 'Bar chart')}">${g}</svg>` +
      (o.stacks && o.legend !== false
        ? `<div class="legend">${st.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`
        : '')
    );
  },
  donut(o) {
    const S = o.size || 220,
      R = S / 2 - 6,
      r = R * 0.62,
      c = S / 2;
    const tot = o.values.reduce((a, b) => a + Math.max(0, b), 0) || 1;
    let a = -Math.PI / 2,
      g = '';
    o.values.forEach((v, i) => {
      v = Math.max(0, v);
      const da = (v / tot) * Math.PI * 2;
      if (da <= 0) return;
      const a2 = a + Math.min(da, Math.PI * 2 - 1e-4);
      const L = da > Math.PI ? 1 : 0;
      const p = (rr, an) => [c + rr * Math.cos(an), c + rr * Math.sin(an)];
      const [x1, y1] = p(R, a),
        [x2, y2] = p(R, a2),
        [x3, y3] = p(r, a2),
        [x4, y4] = p(r, a);
      g +=
        `<path class="dn" style="animation-delay:${(i * 0.06).toFixed(2)}s" d="M${x1},${y1}A${R},${R} ` +
        `0 ${L} 1 ${x2},${y2}L${x3},${y3}A${r},${r} 0 ${L} 0 ${x4},${y4}Z" fill="${o.colors[i]}"><title>${esc(o.labels[i] + ': ' + F.p(v / tot))}</title></path>`;
      a += da;
    });
    g +=
      `<text x="${c}" y="${c - 2}" text-anchor="middle" style="font-size:${S / 9}px;font-weight:700;fill:var(--ink)">${esc(o.center || '')}</text><text ` +
      `x="${c}" y="${c + S / 13}" text-anchor="middle" style="font-size:${S / 18}px;fill:var(--ink-3)">${esc(o.centerSub || '')}</text>`;
    const legend = o.labels
      .map((l, i) => {
        const v = esc(o.fmt ? o.fmt(o.values[i]) : F.p(o.values[i] / tot));
        return `<span><i style="background:${o.colors[i]}"></i>${esc(l)} · <b>${v}</b></span>`;
      })
      .join('');
    return (
      '<div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap">' +
      `<svg viewBox="0 0 ${S} ${S}" style="width:${S}px;max-width:100%">${g}</svg>` +
      `<div class="legend" style="flex-direction:column;gap:6px">${legend}</div></div>`
    );
  },
};
