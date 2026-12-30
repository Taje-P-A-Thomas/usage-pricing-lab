// "Your account": your details, a download of everything you saved (JSON, or CSV per table),
// your recent activity, signing out other devices and deleting the account.
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cookieName, currentSessionHash, getUser } from './auth.js';
import { activityFor, logActivity } from './activity.js';
import { handler, fail } from './route.js';
import { toCSV } from './fmt.js';

/** @typedef {import('./db.js').Db} Db */
/** @typedef {import('./db.js').OwnedTable} OwnedTable */
/** @typedef {import('./auth.js').User} User */
/** @typedef {import('./auth.js').AuthState} AuthState */

/** Rows per table in one download. */
export const EXPORT_LIMIT = 5000;
/** Columns never put in a download: secrets, and the owner id that every row shares. */
const HIDDEN = new Set(['pass_hash', 'code_hash', 'user_id']);
const SAFE_NAME = /^[a-z_][a-z0-9_]*$/;

/**
 * SQL that reads one person's rows of an owned table (newest first by id).
 * @param {OwnedTable} t
 */
export function ownedRowsSql(t) {
  const order = t.order || 'id';
  for (const n of [t.table, t.via?.column, t.via?.parent, order])
    if (n && !SAFE_NAME.test(n)) throw new Error(`Bad table name: ${n}`);
  return t.via
    ? `SELECT x.* FROM ${t.table} x JOIN ${t.via.parent} p ON p.id = x.${t.via.column} WHERE p.user_id = $1 ORDER BY x.${order} LIMIT $2`
    : `SELECT * FROM ${t.table} WHERE user_id = $1 ORDER BY ${order} LIMIT $2`;
}

/** @param {Record<string, unknown>} row */
const tidy = (row) => Object.fromEntries(Object.entries(row).filter(([k]) => !HIDDEN.has(k)));

/**
 * One person's rows of one owned table, without secret columns.
 * @param {Db} db
 * @param {number} userId
 * @param {OwnedTable} t
 * @returns {Promise<Record<string, unknown>[]>}
 */
export async function ownedRows(db, userId, t) {
  return (await db.q(ownedRowsSql(t), [userId, EXPORT_LIMIT])).map(tidy);
}

/**
 * A table's rows as CSV: one header line, objects written as JSON, dates as ISO text.
 * @param {Record<string, unknown>[]} rows
 */
export function rowsToCsv(rows) {
  if (!rows.length) return '';
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  /** @param {unknown} v */
  const cell = (v) =>
    v instanceof Date ? v.toISOString() : v && typeof v === 'object' ? JSON.stringify(v) : v;
  return toCSV([cols, ...rows.map((r) => cols.map((c) => cell(r[c])))]);
}

/**
 * GET /api/account/export: `?format=json` (everything) or `?format=csv&table=<key>`.
 * @param {Db} db
 */
export function exportRoute(db) {
  return handler(db, async ({ user, url }) => {
    const format = url.searchParams.get('format') === 'csv' ? 'csv' : 'json';
    const stamp = new Date().toISOString().slice(0, 10);
    if (format === 'csv') {
      const t = db.owned.find((x) => x.key === url.searchParams.get('table'));
      if (!t) throw fail(400, 'Pick one of your tables to download as CSV.');
      const csv = rowsToCsv(await ownedRows(db, user.id, t));
      await logActivity(db, user.id, 'Downloaded my data', `${t.label} (CSV)`);
      return new Response(csv, {
        headers: {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': `attachment; filename="${db.app}-${t.key}-${stamp}.csv"`,
        },
      });
    }
    /** @type {Record<string, Record<string, unknown>[]>} */
    const tables = {};
    for (const t of db.owned) tables[t.key] = await ownedRows(db, user.id, t);
    await logActivity(db, user.id, 'Downloaded my data', 'everything (JSON)');
    const body = {
      app: db.app,
      exported_at: new Date().toISOString(),
      account: { email: user.email, name: user.name, created_at: user.created_at },
      row_limit_per_table: EXPORT_LIMIT,
      tables,
    };
    return new Response(JSON.stringify(body, null, 2), {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': `attachment; filename="${db.app}-my-data-${stamp}.json"`,
      },
    });
  });
}

/**
 * What the account page shows.
 * @param {Db} db
 * @param {User} user
 */
export async function accountData(db, user) {
  const hash = await currentSessionHash(db);
  const [sess, activity, ...counts] = await Promise.all([
    db.one(
      `SELECT count(*)::int AS n, count(*) FILTER (WHERE id <> $2)::int AS others FROM ${db.T.sessions}
       WHERE user_id = $1 AND expires_at > now()`,
      [user.id, hash || ''],
    ),
    activityFor(db, user.id, 25),
    ...db.owned.map((t) =>
      db.one(`SELECT count(*)::int AS n FROM (${ownedRowsSql(t)}) x`, [user.id, EXPORT_LIMIT]),
    ),
  ]);
  return {
    sessions: sess.n,
    otherSessions: sess.others,
    activity,
    tables: db.owned.map((t, i) => ({ key: t.key, label: t.label, rows: counts[i].n })),
  };
}

/**
 * Deletes an account once its email is typed to confirm. Everything it owns goes with it.
 * @param {Db} db
 * @param {User | null} user
 * @param {string} typed
 * @returns {Promise<AuthState>}
 */
export async function deleteAccountCheck(db, user, typed) {
  if (!user) return { error: 'Sign in first.' };
  if (user.is_demo)
    return { error: 'The shared demo account can’t be deleted. Use “Reset demo data” instead.' };
  if (typed.trim().toLowerCase() !== user.email)
    return { error: 'Type your email address exactly to confirm.' };
  await db.q(`DELETE FROM ${db.T.users} WHERE id = $1`, [user.id]);
  return null;
}

/**
 * Server actions for the account page.
 * @param {Db} db
 */
export function makeAccountActions(db) {
  return {
    /** @param {AuthState} _prev @param {FormData} fd @returns {Promise<AuthState>} */
    async rename(_prev, fd) {
      const u = await getUser(db);
      if (!u) return { error: 'Sign in first.' };
      if (u.is_demo) return { error: 'The demo account’s name stays “Demo visitor”.' };
      const name = String(fd.get('name') || '').trim();
      if (!name) return { error: 'Enter a name.' };
      if (name.length > 80) return { error: 'Keep your name under 80 characters.' };
      await db.q(`UPDATE ${db.T.users} SET name = $1 WHERE id = $2`, [name, u.id]);
      await logActivity(db, u.id, 'Changed my name');
      return { ok: 'Saved.' };
    },
    /** @param {AuthState} _prev @returns {Promise<AuthState>} */
    async signOutOthers(_prev) {
      const u = await getUser(db);
      if (!u) return { error: 'Sign in first.' };
      if (u.is_demo) return { error: 'Other demo visitors share this account, so it stays open.' };
      const hash = await currentSessionHash(db);
      const r = await db.q(
        `DELETE FROM ${db.T.sessions} WHERE user_id = $1 AND id <> $2 RETURNING id`,
        [u.id, hash || ''],
      );
      await logActivity(db, u.id, 'Signed out other devices', `${r.length} ended`);
      return {
        ok: r.length
          ? `Signed out ${r.length} other device${r.length > 1 ? 's' : ''}.`
          : 'No other devices were signed in.',
      };
    },
    /** @param {AuthState} _prev @param {FormData} fd @returns {Promise<AuthState>} */
    async deleteAccount(_prev, fd) {
      const u = await getUser(db);
      const problem = await deleteAccountCheck(db, u, String(fd.get('confirm') || ''));
      if (problem) return problem;
      (await cookies()).delete(cookieName(db));
      redirect('/login?deleted=1');
    },
  };
}
