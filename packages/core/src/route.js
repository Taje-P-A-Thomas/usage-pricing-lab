// Route handler wrapper: auth, JSON body, error handling, basic CSRF guard, and a line in the
// activity log for every change a signed-in person makes.
import { apiUser, DB_DOWN } from './auth.js';
import { describeChange, logActivity } from './activity.js';

/** An error whose message is safe to show, with its HTTP status. @param {number} status @param {string} message */
export const fail = (status, message) => Object.assign(new Error(message), { status });

/**
 * What a route's function gets: the request, the signed-in person (null for a public route), the
 * route's [params], the JSON body (null for GET) and the parsed URL.
 * @typedef {object} RouteArgs
 * @property {Request} req
 * @property {import('./auth.js').User} user
 * @property {Record<string, string | string[]>} params (a [...catch-all] segment is a list)
 * @property {any} body the parsed JSON body, checked by each route with str(), int(), num() and date()
 * @property {URL} url
 */
/** @typedef {{ params?: Promise<Record<string, string>> }} RouteCtx */

/**
 * @param {import('./db.js').Db} db
 * @param {(a: RouteArgs) => unknown} fn returns a Response, or data to send as JSON
 * @param {{ auth?: boolean }} [opts]
 * @returns {(req: Request, ctx?: RouteCtx) => Promise<Response>}
 */
export function handler(db, fn, { auth = true } = {}) {
  return async (req, ctx) => {
    try {
      const write = !['GET', 'HEAD'].includes(req.method);
      // Browsers can't send a cross-site JSON request without a CORS preflight, which we never allow.
      if (write && !(req.headers.get('content-type') || '').includes('application/json'))
        throw fail(415, 'Send JSON.');
      /** @type {import('./auth.js').User | null} */
      let user = null;
      if (auth) {
        const [u, err] = await apiUser(db);
        if (err) return err;
        user = u;
      }
      const params = ctx?.params ? await ctx.params : {};
      let body = null;
      if (write) {
        const raw = await req.text();
        try {
          body = raw.trim() ? JSON.parse(raw) : {};
        } catch {
          throw fail(400, 'Invalid JSON.');
        }
      }
      // On a public route (auth: false) user is null; those routes never read it.
      const r = await fn({
        req,
        user: /** @type {import('./auth.js').User} */ (user),
        params,
        body,
        url: new URL(req.url),
      });
      const res = r instanceof Response ? r : Response.json(r ?? { ok: true });
      if (write && user && res.status < 400) {
        const { action, detail } = describeChange(req.method, new URL(req.url).pathname);
        await logActivity(db, user.id, action, detail);
      }
      return res;
    } catch (err) {
      const e = /** @type {Error & { status?: number, code?: string }} */ (err);
      if (!e.status) console.error(e);
      // No database configured, or it can't be reached: say so plainly (503), so the page can too.
      const down = !e.status && isDbDown(e);
      return Response.json(
        { error: e.status ? e.message : down ? DB_DOWN : 'Something went wrong on the server.' },
        { status: e.status || (down ? 503 : 500) },
      );
    }
  };
}
/**
 * Whether an error means the database is missing or unreachable (rather than a bug).
 * @param {Error & { code?: string }} e
 */
export function isDbDown(e) {
  return (
    /No database configured/.test(e.message) ||
    ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET', '57P01', '57P03', '53300'].includes(
      String(e.code),
    ) ||
    /timeout exceeded when trying to connect|Connection terminated/i.test(e.message)
  );
}

// Coercion helpers for request bodies.
/** @param {unknown} v @param {number} [n] @returns {string} */
export const str = (v, n = 200) =>
  String(v ?? '')
    .trim()
    .slice(0, n);
/** @param {unknown} v @returns {number} */
export const int = (v) => {
  const n = Number.parseInt(/** @type {string} */ (v), 10);
  if (!Number.isFinite(n)) throw fail(400, 'Bad id.');
  return n;
};
/** @param {unknown} v @param {number} [d] @returns {number} */
export const num = (v, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
/** A YYYY-MM-DD date, or null. @param {unknown} v @returns {string | null} */
export const date = (v) =>
  v && /^\d{4}-\d{2}-\d{2}$/.test(/** @type {string} */ (v)) ? /** @type {string} */ (v) : null;
