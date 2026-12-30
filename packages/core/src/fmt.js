/**
 * A number, or a value that reads as one (Postgres sends NUMERIC and COUNT columns as strings).
 * Anything else formats as 0.
 * @typedef {number | string | null | undefined} NumLike
 */

/** HTML-escapes a value for use in markup. @param {unknown} s @returns {string} */
export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) =>
      /** @type {Record<string, string>} */ ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c],
  );
// Rounds first, so a tiny negative like -0.004 prints as 0, never "-0".
/** @param {NumLike} v @param {number} d @returns {number} */
const r0 = (v, d) => {
  const x = +Number(v).toFixed(d);
  return x === 0 ? 0 : x;
};
// toFixed that never prints "-0" or "-0.0"; signed() adds "+" to values that round above zero.
/** @param {NumLike} v @param {number} [d] @returns {string} */
export const fix = (v, d = 0) => {
  const s = (isFinite(Number(v)) ? Number(v) : 0).toFixed(d);
  return /^-0(\.0+)?$/.test(s) ? s.slice(1) : s;
};
/** @param {NumLike} v @param {number} [d] @returns {string} */
export const signed = (v, d = 0) => {
  const s = fix(v, d);
  return (+s > 0 ? '+' : '') + s;
};
// "a" or "an" before a number as it is read aloud: an 8%, an 11.5%, an 18, an 80; a 1.5%, a 110.
/** @param {number | string} num @returns {'a' | 'an'} */
export const article = (num) => {
  const t = String(num).replace(/^[^\d]*/, '');
  const i = t.split('.')[0].replace(/,/g, '');
  if (/^8/.test(i)) return 'an';
  if (/^1[18]/.test(i) && i.length % 3 === 2) return 'an';
  return 'a';
};
// Newer browsers print September as "Sept" in British-style dates; use "Sep" like every other month.
/** @param {string} s @returns {string} */
export const noSept = (s) => String(s).replace(/\bSept\b/g, 'Sep');
/**
 * How dates and times read: a locale tag (undefined means the browser's own) and a time zone.
 * @typedef {{ tag: string | undefined, zone: string }} DateFormat
 */
/**
 * The apps' home format, used on the server and for the first render in the browser so the two
 * match. After hydration, useDateFormat() (in ./date-format.jsx) switches to the visitor's own.
 * @type {DateFormat}
 */
export const HOME_FORMAT = { tag: 'en-GB', zone: 'America/Jamaica' };
/** @param {string | number | Date} v @param {Date} date */
const isPlainDay = (v, date) =>
  typeof v === 'string'
    ? /^\d{4}-\d{2}-\d{2}$/.test(v)
    : !isNaN(date.getTime()) && date.getTime() % 864e5 === 0;
/** Number, money, percent and date formatters. */
export const F = {
  /** @param {NumLike} v @param {number} [d] @returns {string} */
  n: (v, d = 0) =>
    (isFinite(Number(v)) ? r0(v, d) : 0).toLocaleString('en-US', {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    }),
  /** @param {NumLike} v @param {string} [cur] @param {number} [d] @returns {string} */
  m: (v, cur = 'USD', d = 0) => {
    const s = cur === 'JMD' ? 'J$' : 'US$';
    const x = isFinite(Number(v)) ? r0(v, d) : 0;
    return (x < 0 ? '-' : '') + s + F.n(Math.abs(x), d);
  },
  /** @param {NumLike} raw @param {string} [cur] @returns {string} */
  k: (raw, cur) => {
    const v = isFinite(Number(raw)) ? Number(raw) : 0;
    const a = Math.abs(v),
      s = cur ? (cur === 'JMD' ? 'J$' : 'US$') : '';
    let t;
    if (a >= 1e9) t = (a / 1e9).toFixed(a >= 1e10 ? 0 : 1) + 'B';
    else if (a >= 1e6) t = (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M';
    else if (a >= 1e3) t = (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'K';
    else t = String(Math.round(a));
    return (v < 0 && t !== '0' ? '-' : '') + s + t;
  },
  /** @param {NumLike} v @param {number} [d] @returns {string} */
  p: (v, d = 1) => (isFinite(Number(v)) ? r0(Number(v) * 100, d).toFixed(d) : '0') + '%',
  /**
   * A calendar date. Plain dates (YYYY-MM-DD, or midnight UTC as Postgres DATE columns arrive) keep
   * their day everywhere; timestamps read on the given clock.
   * @param {string | number | Date | null | undefined} v @param {DateFormat} [f] @returns {string}
   */
  d: (v, f = HOME_FORMAT) => {
    if (!v) return '';
    const date = new Date(v);
    return noSept(
      date.toLocaleDateString(f.tag, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: isPlainDay(v, date) ? 'UTC' : f.zone,
      }),
    );
  },
  /** A date and time on the given clock. @param {string | number | Date | null | undefined} v @param {DateFormat} [f] @returns {string} */
  dt: (v, f = HOME_FORMAT) =>
    v
      ? noSept(
          new Date(v).toLocaleString(f.tag, {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
            timeZone: f.zone,
          }),
        )
      : '',
};
/** Seeded pseudo-random numbers in [0, 1). @param {number} seed @returns {() => number} */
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
/** @param {unknown[][]} rows @returns {string} */
export function toCSV(rows) {
  return rows
    .map((r) =>
      r
        .map((cell) => {
          let c = cell == null ? '' : String(cell);
          if (/^[=+@\t\r]/.test(c) || /^-[^0-9.]/.test(c)) c = "'" + c;
          return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
        })
        .join(','),
    )
    .join('\n');
}
/** Saves text as a file in the browser. @param {string} name @param {string} text @param {string} [type] */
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
/** @template T @param {() => T} fn @returns {T} */
export function withKeepalive(fn) {
  KEEP = true;
  try {
    return fn();
  } finally {
    KEEP = false;
  }
}
/**
 * Calls one of the app's JSON routes and returns the parsed reply (whatever that route sends).
 * @param {string} url
 * @param {{ method?: string, body?: unknown }} [opts]
 * @returns {Promise<any>}
 */
export async function api(url, opts = {}) {
  const method = opts.method || (opts.body ? 'POST' : 'GET');
  const write = !['GET', 'HEAD'].includes(method);
  // Every write is sent as JSON (the server refuses anything else), even a DELETE with no body.
  const body = write ? JSON.stringify(opts.body ?? {}) : undefined;
  // Browsers cap keepalive bodies at 64 KB; a larger one is sent as a normal request.
  const keepalive = KEEP && (!body || body.length < 60000);
  /** @type {Response} */
  let r;
  try {
    r = await fetch(url, {
      method,
      headers: write ? { 'content-type': 'application/json' } : {},
      body,
      keepalive,
      // A sleeping free-tier database can take a few seconds to wake; past this, give up clearly.
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
  } catch (e) {
    const name = /** @type {Error} */ (e).name;
    throw new Error(
      name === 'TimeoutError'
        ? 'The server took too long to answer. Nothing was lost; try again.'
        : (write ? 'Not saved: ' : '') +
            "you seem to be offline or the server can't be reached. Try again in a moment.",
    );
  }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Error('Your session has ended. Sign in again to carry on.');
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
  return j;
}
/** How long api() waits for an answer. */
export const API_TIMEOUT_MS = 25_000;
