// The owner (admin) view's data: accounts, what they hold, recent activity and data-health checks.
// Owners see everything and can change roles. The shared demo account gets a read-only version
// with every other person's name and email hidden, so visitors can see what the owner sees
// without seeing who uses the app.
import { getUser } from './auth.js';
import { logActivity } from './activity.js';
import { LIMITS, WINDOW_MINUTES } from './login-limit.js';
import { ROLES } from './schema.js';

/** @typedef {import('./db.js').Db} Db */
/** @typedef {import('./db.js').OwnedTable} OwnedTable */
/** @typedef {import('./auth.js').User} User */
/** @typedef {import('./auth.js').AuthState} AuthState */
/**
 * @typedef {object} AdminUser
 * @property {number} id
 * @property {string} name
 * @property {string | null} email null when hidden (demo view)
 * @property {string} role
 * @property {boolean} is_demo
 * @property {string} created_at
 * @property {string | null} last_seen_at
 * @property {number} sessions signed-in devices
 * @property {number} records rows across the app's own tables
 */
/** @typedef {{ label: string, status: 'ok' | 'warn' | 'bad', note: string }} HealthCheck */
/**
 * @typedef {object} AdminData
 * @property {'owner' | 'demo'} access
 * @property {{ accounts: number, new7: number, active7: number, owners: number, records: number }} totals
 * @property {AdminUser[]} users
 * @property {{ page: number, pages: number, perPage: number, total: number }} paging
 * @property {{ id: number, who: string, action: string, detail: string, at: string }[]} activity
 * @property {{ label: string, rows: number }[]} tables
 * @property {HealthCheck[]} health
 */

export const PER_PAGE = 50;
const SAFE_NAME = /^[a-z_][a-z0-9_]*$/;

/**
 * SQL that counts an owned table's rows per account: `SELECT user_id, count(*) ...`.
 * @param {OwnedTable} t
 */
export function countByUserSql(t) {
  for (const n of [t.table, t.via?.column, t.via?.parent])
    if (n && !SAFE_NAME.test(n)) throw new Error(`Bad table name: ${n}`);
  return t.via
    ? `SELECT p.user_id, count(*)::int AS n FROM ${t.table} x JOIN ${t.via.parent} p ON p.id = x.${t.via.column} GROUP BY p.user_id`
    : `SELECT user_id, count(*)::int AS n FROM ${t.table} GROUP BY user_id`;
}

/**
 * Hides a person's details for the demo view: everyone but the demo account becomes "Member #id".
 * @param {{ id: number, name: string, email: string, is_demo: boolean }} u
 * @param {boolean} masked
 */
export function shownAs(u, masked) {
  if (u.is_demo) return { name: 'Demo visitor', email: masked ? null : u.email };
  return masked ? { name: `Member #${u.id}`, email: null } : { name: u.name, email: u.email };
}

/**
 * Pass/attention/problem checks from raw figures.
 * @param {{ pingMs: number, demoAgeH: number | null, expired: number, lockouts: number, failing: number }} f
 * @returns {HealthCheck[]}
 */
export function healthChecks({ pingMs, demoAgeH, expired, lockouts, failing }) {
  return [
    {
      label: 'Database',
      status: pingMs < 1500 ? 'ok' : 'warn',
      note: `Answered in ${pingMs} ms${pingMs < 1500 ? '' : ' (it may have been waking up)'}.`,
    },
    {
      label: 'Demo data',
      status: demoAgeH == null ? 'warn' : demoAgeH <= 24 ? 'ok' : 'warn',
      note:
        demoAgeH == null
          ? 'No demo account yet; it is built on the first demo visit.'
          : demoAgeH <= 24
            ? `Rebuilt ${Math.round(demoAgeH)} h ago; it refreshes every 24 h.`
            : 'Older than a day; it rebuilds on the next demo visit.',
    },
    {
      label: 'Old sign-ins',
      status: expired < 500 ? 'ok' : 'warn',
      note: `${expired} expired session${expired === 1 ? '' : 's'} waiting to be cleared (cleared automatically).`,
    },
    {
      label: 'Sign-in protection',
      status: lockouts ? 'warn' : 'ok',
      note: lockouts
        ? `${lockouts} email or address paused after too many wrong passwords in the last ${WINDOW_MINUTES} min.`
        : `${failing} recent wrong-password counter${failing === 1 ? '' : 's'}; nobody is paused.`,
    },
  ];
}

/**
 * Everything the admin view shows, or null when this account may not open it.
 * @param {Db} db
 * @param {User} user
 * @param {{ page?: number }} [opt]
 * @returns {Promise<AdminData | null>}
 */
export async function adminData(db, user, { page = 1 } = {}) {
  if (!user.access) return null;
  const masked = user.access !== 'owner';
  const t0 = Date.now();
  await db.q('SELECT 1');
  const pingMs = Date.now() - t0;
  const T = db.T;
  const [totals, counts, sess, attempts, demo] = await Promise.all([
    db.one(`SELECT count(*) FILTER (WHERE NOT is_demo)::int AS accounts,
        count(*) FILTER (WHERE NOT is_demo AND created_at > now() - interval '7 days')::int AS new7,
        count(*) FILTER (WHERE NOT is_demo AND last_seen_at > now() - interval '7 days')::int AS active7,
        count(*) FILTER (WHERE role = 'owner')::int AS owners FROM ${T.users}`),
    Promise.all(db.owned.map((t) => db.q(countByUserSql(t)))),
    db.one(`SELECT count(*) FILTER (WHERE expires_at <= now())::int AS expired FROM ${T.sessions}`),
    db.one(
      `SELECT count(*) FILTER (WHERE fails > 0)::int AS failing,
         count(*) FILTER (WHERE fails >= CASE WHEN key LIKE 'ip:%' THEN $2::int ELSE $1::int END)::int AS lockouts
       FROM ${T.attempts} WHERE first_at > now() - make_interval(mins => $3)`,
      [LIMITS.acct, LIMITS.ip, WINDOW_MINUTES],
    ),
    db.one(
      `SELECT extract(epoch FROM now() - created_at) / 3600 AS h FROM ${T.users} WHERE is_demo LIMIT 1`,
    ),
  ]);
  /** @type {Map<number, number>} */
  const perUser = new Map();
  const tables = db.owned.map((t, i) => {
    let rows = 0;
    for (const r of counts[i]) {
      rows += r.n;
      perUser.set(r.user_id, (perUser.get(r.user_id) || 0) + r.n);
    }
    return { label: t.label, rows };
  });
  const total = totals.accounts + (demo ? 1 : 0);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const p = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  const rows = await db.q(
    `SELECT u.id, u.name, u.email, u.role, u.is_demo, u.created_at, u.last_seen_at,
       (SELECT count(*)::int FROM ${T.sessions} s WHERE s.user_id = u.id AND s.expires_at > now()) AS sessions
     FROM ${T.users} u ORDER BY u.is_demo DESC, u.created_at DESC LIMIT $1 OFFSET $2`,
    [PER_PAGE, (p - 1) * PER_PAGE],
  );
  const log = await db.q(
    `SELECT a.id, a.action, a.detail, a.at, u.id AS uid, u.name, u.email, u.is_demo
     FROM ${T.activity} a JOIN ${T.users} u ON u.id = a.user_id ORDER BY a.at DESC, a.id DESC LIMIT 40`,
  );
  return {
    access: masked ? 'demo' : 'owner',
    totals: { ...totals, records: tables.reduce((s, t) => s + t.rows, 0) },
    users: rows.map((u) => ({
      ...u,
      ...shownAs(u, masked),
      records: perUser.get(u.id) || 0,
    })),
    paging: { page: p, pages, perPage: PER_PAGE, total },
    activity: log.map((a) => ({
      id: a.id,
      who: shownAs({ id: a.uid, name: a.name, email: a.email, is_demo: a.is_demo }, masked).name,
      action: a.action,
      detail: a.detail,
      at: a.at,
    })),
    tables,
    health: healthChecks({
      pingMs,
      demoAgeH: demo ? Number(demo.h) : null,
      expired: sess.expired,
      lockouts: attempts.lockouts,
      failing: attempts.failing,
    }),
  };
}

/**
 * What happens when an owner changes someone's role. Returns a message for the form.
 * @param {Db} db
 * @param {User | null} actor
 * @param {number} targetId
 * @param {string} role
 * @returns {Promise<AuthState>}
 */
export async function changeRole(db, actor, targetId, role) {
  if (actor?.access !== 'owner')
    return { error: 'Only an owner can change roles. The demo view is read-only.' };
  if (!(/** @type {readonly string[]} */ (ROLES).includes(role))) return { error: 'Unknown role.' };
  if (!Number.isInteger(targetId)) return { error: 'Pick an account.' };
  if (targetId === actor.id) return { error: "You can't change your own role." };
  const t = await db.one(`SELECT id, is_demo, role FROM ${db.T.users} WHERE id = $1`, [targetId]);
  if (!t) return { error: 'That account no longer exists.' };
  if (t.is_demo) return { error: 'The demo account always stays a member.' };
  if (t.role === role) return { ok: 'No change.' };
  await db.q(`UPDATE ${db.T.users} SET role = $1 WHERE id = $2`, [role, targetId]);
  await logActivity(db, actor.id, `Changed a role to ${role}`, `account ${targetId}`);
  return { ok: `Account ${targetId} is now ${role === 'owner' ? 'an owner' : 'a member'}.` };
}

/**
 * Server actions for the admin view.
 * @param {Db} db
 * @returns {{ setRole: (prev: AuthState, fd: FormData) => Promise<AuthState> }}
 */
export function makeAdminActions(db) {
  return {
    async setRole(_prev, fd) {
      const actor = await getUser(db);
      return changeRole(db, actor, Number(fd.get('user_id')), String(fd.get('role') || ''));
    },
  };
}
