// The activity log: one line for each sign-in, save and delete, so an account (and the app's owner)
// can see what changed and when. Entries never hold passwords, tokens or request bodies.
// Logging is best effort: a failed log line never stops the change it describes.

/** @typedef {import('./db.js').Db} Db */
/**
 * One line of the log.
 * @typedef {{ id: number, user_id: number, action: string, detail: string, at: string }} Activity
 */

/** Entries older than this are removed. */
export const KEEP_DAYS = 90;
/** At most this many entries are kept per account (the newest). */
export const KEEP_PER_USER = 500;

const VERBS = /** @type {Record<string, string>} */ ({
  POST: 'Created',
  PUT: 'Saved',
  PATCH: 'Updated',
  DELETE: 'Deleted',
});

/** Endpoints named after what they do, and how the log says it. */
const DOING = /** @type {Record<string, string>} */ ({
  clear: 'Cleared',
  tamper: 'Tampered with',
  verify: 'Verified',
  decide: 'Ran an access check',
  simulate: 'Ran a simulation',
  preview: 'Previewed a pipeline',
  compare: 'Compared gateways',
  drop: 'Dropped a parcel at',
  pickup: 'Collected a parcel from',
  refund: 'Refunded',
  duplicate: 'Duplicated',
  checkin: 'Checked in a ticket',
  project: 'Ran a projection for',
  export: 'Exported',
});
/** `stalls` -> `stall`, `queries` -> `query`; words like `canvas` and `access` stay. @param {string} s */
const single = (s) =>
  (/ies$/.test(s)
    ? s.replace(/ies$/, 'y')
    : /(ss|us|is|as)$/.test(s)
      ? s
      : s.replace(/s$/, '')
  ).replace(/[-_]/g, ' ');
/** @param {string} s */
const isId = (s) => /^\d+$/.test(s);

/**
 * Describes a change made through the API in plain words, from its method and path.
 * `PATCH /api/stalls/12` becomes `Updated stall 12`, `POST /api/events/4/tiers` becomes
 * `Created tier` (detail `event 4`) and `POST /api/hubs/3/drop` becomes `Dropped a parcel at hub 3`.
 * @param {string} method
 * @param {string} pathname
 * @returns {{ action: string, detail: string }}
 */
export function describeChange(method, pathname) {
  const parts = pathname
    .replace(/^\/api\//, '')
    .split('/')
    .filter(Boolean)
    .slice(0, 8);
  if (parts[0] === 'gw')
    return {
      action: 'Sent a test request through the gateway',
      detail: `${method} /${parts.slice(1).join('/')}`.slice(0, 200),
    };
  /** @type {string[]} */
  const named = [];
  for (let i = 0; i < parts.length; i++)
    if (!isId(parts[i]))
      named.push(
        isId(parts[i + 1] || '') ? `${single(parts[i])} ${parts[i + 1]}` : single(parts[i]),
      );
  const last = parts.filter((x) => !isId(x)).pop() || '';
  if (DOING[last]) {
    const on = named.slice(0, -1);
    return {
      action: [DOING[last], on.pop()].filter(Boolean).join(' ').slice(0, 120),
      detail: on.join(' · ').slice(0, 200),
    };
  }
  const thing = named.pop() || 'record';
  return {
    action: `${VERBS[method] || method} ${thing}`.slice(0, 120),
    detail: named.join(' · ').slice(0, 200),
  };
}

/**
 * Adds a line to an account's log, and now and then clears out old lines.
 * @param {Db} db
 * @param {number} userId
 * @param {string} action such as `Signed in` or `Updated stall 12`
 * @param {string} [detail]
 * @returns {Promise<void>}
 */
export async function logActivity(db, userId, action, detail = '') {
  try {
    await db.q(`INSERT INTO ${db.T.activity} (user_id, action, detail) VALUES ($1, $2, $3)`, [
      userId,
      String(action).slice(0, 120),
      String(detail).slice(0, 200),
    ]);
    if (Math.random() < 0.05) await pruneActivity(db, userId);
  } catch (e) {
    console.error('activity log:', /** @type {Error} */ (e).message);
  }
}

/**
 * Removes entries past their age, and an account's entries beyond the newest KEEP_PER_USER.
 * @param {Db} db
 * @param {number} userId
 */
export async function pruneActivity(db, userId) {
  await db.q(`DELETE FROM ${db.T.activity} WHERE at < now() - make_interval(days => $1)`, [
    KEEP_DAYS,
  ]);
  await db.q(
    `DELETE FROM ${db.T.activity} WHERE user_id = $1 AND id NOT IN
       (SELECT id FROM ${db.T.activity} WHERE user_id = $1 ORDER BY at DESC, id DESC LIMIT $2)`,
    [userId, KEEP_PER_USER],
  );
}

/**
 * The newest lines of one account's log.
 * @param {Db} db
 * @param {number} userId
 * @param {number} [limit]
 * @returns {Promise<Activity[]>}
 */
export function activityFor(db, userId, limit = 25) {
  return db.q(
    `SELECT id, user_id, action, detail, at FROM ${db.T.activity} WHERE user_id = $1
     ORDER BY at DESC, id DESC LIMIT $2`,
    [userId, Math.min(200, Math.max(1, limit))],
  );
}
