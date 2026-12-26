// Route handler wrapper: auth, JSON body, error handling, basic CSRF guard.
import { apiUser } from './auth.js';

export const fail = (status, message) => Object.assign(new Error(message), { status });

export function handler(db, fn, { auth = true } = {}) {
  return async (req, ctx) => {
    try {
      const write = !['GET', 'HEAD'].includes(req.method);
      // Browsers can't send a cross-site JSON request without a CORS preflight, which we never allow.
      if (write && !(req.headers.get('content-type') || '').includes('application/json'))
        throw fail(415, 'Send JSON.');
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
      const r = await fn({ req, user, params, body, url: new URL(req.url) });
      return r instanceof Response ? r : Response.json(r ?? { ok: true });
    } catch (e) {
      if (!e.status) console.error(e);
      return Response.json(
        { error: e.status ? e.message : 'Something went wrong on the server.' },
        { status: e.status || 500 },
      );
    }
  };
}
// Coercion helpers for request bodies.
export const str = (v, n = 200) =>
  String(v ?? '')
    .trim()
    .slice(0, n);
export const int = (v) => {
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n)) throw fail(400, 'Bad id.');
  return n;
};
export const num = (v, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
export const date = (v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
