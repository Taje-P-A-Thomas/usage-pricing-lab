// Limits on password sign-in attempts, so nobody can guess passwords by trying many in a row.
// Failures are counted per account (the email typed) and per visitor IP address in the app's
// <prefix>login_attempts table, so the limit holds across every serverless instance.
// - 5 failed tries for one email within 15 minutes pause sign-in for that email until the
//   15 minutes are up. A correct password before then clears the count.
// - 20 failed tries from one IP address within 15 minutes pause sign-in from that address the same
//   way (higher, because a school or office can share one address).
// The demo account's one-click sign-in doesn't use a password, so it is never limited.
import { verifyPassword } from './password.js';

export const WINDOW_MINUTES = 15;
export const LIMITS = { acct: 5, ip: 20 };

/** @param {string} p table prefix */
export const LOGIN_ATTEMPTS_SCHEMA = (p) => `
CREATE TABLE IF NOT EXISTS ${p}login_attempts (
  key         TEXT PRIMARY KEY,
  fails       INT NOT NULL DEFAULT 0,
  first_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

/**
 * The visitor's IP address from the request headers. On Vercel, x-real-ip and the first entry of
 * x-forwarded-for are set by Vercel itself and can't be faked by the visitor.
 * @param {{ get(name: string): string | null }} headers
 * @returns {string} the address, or '' when there is none (then only the per-account limit applies)
 */
export function clientIp(headers) {
  const real = (headers.get('x-real-ip') || '').trim();
  if (real) return real.slice(0, 64);
  const fwd = (headers.get('x-forwarded-for') || '').split(',')[0].trim();
  return fwd.slice(0, 64);
}

/**
 * The counters a sign-in attempt touches.
 * @param {string} email
 * @param {string} ip
 * @returns {string[]} keys such as `acct:ana@example.com` and `ip:203.0.113.9`
 */
export function attemptKeys(email, ip) {
  return [`acct:${email}`, ...(ip ? [`ip:${ip}`] : [])];
}

/** @param {string} key */
const limitFor = (key) => (key.startsWith('ip:') ? LIMITS.ip : LIMITS.acct);

/**
 * The message shown while sign-in is paused.
 * @param {number} seconds time left
 */
export function lockMessage(seconds) {
  const mins = Math.max(1, Math.ceil(seconds / 60));
  return `Too many sign-in attempts. For your security, sign-in is paused for ${mins} minute${
    mins === 1 ? '' : 's'
  }. Try again then, or explore the demo account.`;
}

/**
 * Whether any of the counters is over its limit right now.
 * @param {Array<{ key: string, fails: number, secs_left: number }>} rows current counters
 * @returns {string | null} the message to show, or null when sign-in may go ahead
 */
export function lockFrom(rows) {
  let wait = 0;
  for (const r of rows)
    if (r.secs_left > 0 && Number(r.fails) >= limitFor(r.key))
      wait = Math.max(wait, Number(r.secs_left));
  return wait > 0 ? lockMessage(wait) : null;
}

/**
 * @typedef {{
 *   T: { attempts: string, users: string },
 *   q: (text: string, params?: any[]) => Promise<any[]>,
 * }} LimitDb
 */

/**
 * Checks the counters before a password is checked.
 * @param {LimitDb} db
 * @param {string[]} keys from attemptKeys()
 * @returns {Promise<string | null>} the message to show, or null when sign-in may go ahead
 */
export async function loginLocked(db, keys) {
  const rows = await db.q(
    `SELECT key, fails,
            extract(epoch FROM first_at + make_interval(mins => $2) - now())::float AS secs_left
       FROM ${db.T.attempts} WHERE key = ANY($1)`,
    [keys, WINDOW_MINUTES],
  );
  return lockFrom(rows);
}

/**
 * Counts one failed attempt against each key. A counter older than the window starts again at 1.
 * @param {LimitDb} db
 * @param {string[]} keys
 */
export async function noteFailure(db, keys) {
  if (Math.random() < 0.05)
    await db.q(`DELETE FROM ${db.T.attempts} WHERE first_at < now() - make_interval(mins => $1)`, [
      WINDOW_MINUTES,
    ]);
  const t = db.T.attempts;
  for (const key of keys)
    await db.q(
      `INSERT INTO ${t} (key, fails, first_at) VALUES ($1, 1, now())
       ON CONFLICT (key) DO UPDATE SET
         fails = CASE WHEN ${t}.first_at < now() - make_interval(mins => $2) THEN 1
                      ELSE ${t}.fails + 1 END,
         first_at = CASE WHEN ${t}.first_at < now() - make_interval(mins => $2) THEN now()
                         ELSE ${t}.first_at END`,
      [key, WINDOW_MINUTES],
    );
}

/**
 * Clears an account's counter after a correct password. The IP counter is kept, so one working
 * account can't be used to reset the limit for guesses at others.
 * @param {LimitDb} db
 * @param {string} email
 */
export async function clearAccount(db, email) {
  await db.q(`DELETE FROM ${db.T.attempts} WHERE key = $1`, [`acct:${email}`]);
}

// Checked when the email has no account, so a wrong email takes as long as a wrong password.
const NO_ACCOUNT_HASH = `scrypt$${'0'.repeat(32)}$${'0'.repeat(128)}`;
const MISMATCH = 'That email and password do not match an account.';

/**
 * Checks an email and password against the app's users, within the attempt limits.
 * @param {LimitDb & { one: (text: string, params?: any[]) => Promise<any> }} db
 * @param {{ email: string, password: string, ip: string }} attempt email already lower-cased
 * @returns {Promise<{ userId: number, error?: undefined } | { error: string, userId?: undefined }>} the user's id, or the message to show
 */
export async function checkSignIn(db, { email, password, ip }) {
  const keys = attemptKeys(email, ip);
  const locked = await loginLocked(db, keys);
  if (locked) return { error: locked };
  const u = await db.one(
    `SELECT id, pass_hash FROM ${db.T.users} WHERE email = $1 AND NOT is_demo`,
    [email],
  );
  const ok = await verifyPassword(password, u ? u.pass_hash : NO_ACCOUNT_HASH);
  if (!u || !ok) {
    await noteFailure(db, keys);
    return { error: (await loginLocked(db, keys)) || MISMATCH };
  }
  await clearAccount(db, email);
  return { userId: u.id };
}
