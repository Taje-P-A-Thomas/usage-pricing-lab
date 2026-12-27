import { handler, int, str, num, fail } from '@pillar/core/route';
import { db, plain } from '@/lib/db';
import { month } from '@/lib/fields';
export const dynamic = 'force-dynamic';
const UPSERT =
  'INSERT INTO ue_usage (user_id, customer_id, month, units) VALUES ($1,$2,$3,$4) ON ' +
  'CONFLICT (customer_id, month) DO UPDATE SET units = EXCLUDED.units RETURNING id, ' +
  "customer_id, to_char(month, 'YYYY-MM') AS month, units";
export const POST = handler(db, async ({ user, body }) => {
  /** @type {Record<string, unknown>[]} */
  const list = Array.isArray(body.rows) ? body.rows : [body];
  if (!list.length) throw fail(400, 'Nothing to save.');
  if (list.length > 5000) throw fail(400, 'Send up to 5,000 rows at a time.');
  const custs = await db.q('SELECT id, lower(name) AS name FROM ue_customers WHERE user_id = $1', [
    user.id,
  ]);
  const byId = new Map(custs.map((c) => [c.id, c.id])),
    byName = new Map(custs.map((c) => [c.name, c.id]));
  const max = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 7);
  const rows = list.map((r, i) => {
    const pre = list.length > 1 ? `Row ${i + 1}: ` : '';
    const cid =
      r.customer_id != null
        ? byId.get(Number(r.customer_id))
        : byName.get(
            String(r.customer || '')
              .trim()
              .toLowerCase(),
          );
    if (!cid) throw fail(400, `${pre}Customer not found.`);
    const m = month(r.month, `${pre}Month`);
    if (m.slice(0, 7) > max) throw fail(400, `${pre}Month is in the future.`);
    const u = Number(String(r.units ?? '').replace(/,/g, ''));
    if (!Number.isFinite(u) || u < 0 || u > 1e10)
      throw fail(400, `${pre}Units must be a number of 0 or more.`);
    return [cid, m, Math.round(u)];
  });
  const saved = await db.tx(async (c) => {
    const out = [];
    for (const [cid, m, u] of rows) out.push((await c.query(UPSERT, [user.id, cid, m, u])).rows[0]);
    return out;
  });
  return { saved: plain(saved).map((s) => ({ ...s, units: +s.units })) };
});
