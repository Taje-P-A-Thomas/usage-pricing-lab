// Server-side session handling: an httpOnly cookie holds a random token, and the sessions table
// keeps only that token's SHA-256 hash, so a copy of the database can't be used to sign in.
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createHash, randomBytes } from 'node:crypto';
import { hashPassword } from './password.js';
import { checkSignIn, clientIp } from './login-limit.js';
import { logActivity } from './activity.js';
import { accessOf } from './access.js';

/** @typedef {import('./db.js').Db} Db */
/**
 * The signed-in person. `access` says whether they may open the admin view (see access.js).
 * @typedef {{ id: number, email: string, name: string, is_demo: boolean, role: string,
 *   created_at: string, access: import('./access.js').Access }} User
 */
/** What a form shows after it is sent: nothing yet, what went wrong, or what was done. */
/** @typedef {{ error?: string, ok?: string } | null | undefined} AuthState */
/**
 * @typedef {object} AuthActions
 * @property {(prev: AuthState, fd: FormData) => Promise<AuthState>} login
 * @property {(prev: AuthState, fd: FormData) => Promise<AuthState>} signup
 * @property {() => Promise<void>} demo
 * @property {() => Promise<void>} logout
 * @property {() => Promise<void>} resetDemo
 */

const DAYS = 30;
/** Shown when the database can't be reached, instead of a crash. */
export const DB_DOWN =
  "We couldn't reach the database just now. Your data is safe; try again in a minute.";
/** @param {Db} db */
export const cookieName = (db) => `${db.app}_sid`;
/** The value stored for a session token. @param {string} token */
export const tokenHash = (token) => createHash('sha256').update(token).digest('hex');

/** The hash of this visitor's session token, or null. @param {Db} db */
export async function currentSessionHash(db) {
  const sid = (await cookies()).get(cookieName(db))?.value;
  return sid ? tokenHash(sid) : null;
}

/** @param {Db} db @returns {Promise<User | null>} */
export async function getUser(db) {
  const hash = await currentSessionHash(db);
  if (!hash) return null;
  const u = await db.one(
    `SELECT u.id, u.email, u.name, u.is_demo, u.role, u.created_at,
       (u.is_demo AND u.created_at < now() - interval '24 hours') AS demo_stale,
       (u.last_seen_at IS NULL OR u.last_seen_at < now() - interval '10 minutes') AS seen_stale
     FROM ${db.T.sessions} s JOIN ${db.T.users} u ON u.id = s.user_id
     WHERE s.id = $1 AND s.expires_at > now()`,
    [hash],
  );
  if (!u) return null;
  // A returning demo visitor gets the daily rebuild too, so "today" and "overdue" stay meaningful.
  if (u.demo_stale) await db.ensureDemo();
  // "Last seen" for the admin view, written at most every 10 minutes per account.
  if (u.seen_stale)
    await db.q(`UPDATE ${db.T.users} SET last_seen_at = now() WHERE id = $1`, [u.id]);
  delete u.demo_stale;
  delete u.seen_stale;
  u.access = accessOf(u);
  return u;
}
/** The signed-in person, or a redirect to the sign-in page. @param {Db} db @returns {Promise<User>} */
export async function requireUser(db) {
  const u = await getUser(db);
  if (!u) redirect('/login');
  return u;
}
/**
 * Like getUser, for the sign-in page: says when the database is down instead of throwing.
 * @param {Db} db
 * @returns {Promise<{ user: User | null, dbError: string | null }>}
 */
export async function getUserSafe(db) {
  try {
    return { user: await getUser(db), dbError: null };
  } catch (e) {
    console.error('sign-in page:', /** @type {Error} */ (e).message);
    return { user: null, dbError: DB_DOWN };
  }
}
/** @param {Db} db @param {number} userId */
async function startSession(db, userId) {
  const sid = randomBytes(32).toString('hex');
  if (Math.random() < 0.05) await db.q(`DELETE FROM ${db.T.sessions} WHERE expires_at < now()`);
  await db.q(
    `INSERT INTO ${db.T.sessions} (id, user_id, expires_at) VALUES ($1, $2, now() + interval '${DAYS} days')`,
    [tokenHash(sid), userId],
  );
  (await cookies()).set(cookieName(db), sid, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: DAYS * 86400,
    secure: process.env.NODE_ENV === 'production',
  });
}
/** @param {unknown} s @param {number} [n] */
const clean = (s, n = 200) =>
  String(s || '')
    .trim()
    .slice(0, n);
export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Checks a sign-up form. Returns the first problem in plain words, or null.
 * @param {{ email: string, password: string, name: string }} f
 * @returns {string | null}
 */
export function signupProblem({ email, password, name }) {
  if (!EMAIL_RE.test(email)) return 'Enter a valid email address.';
  if (email.length > 160) return 'That email address is too long.';
  if (name.length > 80) return 'Keep your name under 80 characters.';
  if (password.length < 8) return 'Use a password of at least 8 characters.';
  if (password.length > 200) return 'Use a password of at most 200 characters.';
  return null;
}

/** @param {Db} db @returns {AuthActions} */
export function makeAuthActions(db) {
  return {
    async login(_prev, fd) {
      const email = clean(fd.get('email')).toLowerCase();
      const password = String(fd.get('password') || '');
      if (!email || !password) return { error: 'Enter your email and password.' };
      try {
        // Failed tries are limited per email and per IP address (see login-limit.js).
        const ip = clientIp(await headers());
        const r = await checkSignIn(db, { email, password, ip });
        if (r.error !== undefined) return { error: r.error };
        await startSession(db, r.userId);
        await logActivity(db, r.userId, 'Signed in');
      } catch (e) {
        console.error('sign-in:', /** @type {Error} */ (e).message);
        return { error: DB_DOWN };
      }
      redirect('/');
    },
    async signup(_prev, fd) {
      const email = clean(fd.get('email'), 400).toLowerCase();
      const name = clean(fd.get('name'), 400) || email.split('@')[0].slice(0, 80);
      const pw = String(fd.get('password') || '');
      const problem = signupProblem({ email, password: pw, name });
      if (problem) return { error: problem };
      const sample = fd.get('sample') === 'on';
      try {
        if (await db.one(`SELECT 1 FROM ${db.T.users} WHERE email = $1`, [email]))
          return { error: 'An account with that email already exists. Sign in instead.' };
        const hash = await hashPassword(pw);
        const id = await db.tx(async (c) => {
          /** @type {{ rows: { id: number }[] }} */
          const r = await c.query(
            `INSERT INTO ${db.T.users} (email, name, pass_hash) VALUES ($1, $2, $3) RETURNING id`,
            [email, name, hash],
          );
          if (sample) await db.seedUser(c, r.rows[0].id, { demo: false });
          return r.rows[0].id;
        });
        await startSession(db, id);
        await logActivity(db, id, 'Created the account', sample ? 'with sample data' : '');
      } catch (e) {
        if (/** @type {Error & { code?: string }} */ (e).code === '23505')
          return { error: 'An account with that email already exists. Sign in instead.' };
        console.error('sign-up:', /** @type {Error} */ (e).message);
        return { error: DB_DOWN };
      }
      redirect('/');
    },
    async demo() {
      const id = await db.ensureDemo();
      await startSession(db, id);
      await logActivity(db, id, 'Opened the demo');
      redirect('/');
    },
    async logout() {
      const jar = await cookies();
      const sid = jar.get(cookieName(db))?.value;
      if (sid) {
        const row = await db.one(`DELETE FROM ${db.T.sessions} WHERE id = $1 RETURNING user_id`, [
          tokenHash(sid),
        ]);
        if (row) await logActivity(db, row.user_id, 'Signed out');
      }
      jar.delete(cookieName(db));
      redirect('/login');
    },
    async resetDemo() {
      const u = await getUser(db);
      if (!u?.is_demo) return;
      await db.tx(async (c) => {
        await c.query(`DELETE FROM ${db.T.users} WHERE id = $1`, [u.id]);
        const r = await c.query(
          `INSERT INTO ${db.T.users} (id, email, name, pass_hash, is_demo) VALUES ($1, $2, 'Demo visitor', $3, TRUE) RETURNING id`,
          [u.id, u.email, await hashPassword(crypto.randomUUID())],
        );
        await db.seedUser(c, r.rows[0].id, { demo: true });
      });
      await startSession(db, u.id);
      await logActivity(db, u.id, 'Reset the demo data');
      redirect('/');
    },
  };
}

// For route handlers: returns the user or a 401 JSON response.
/** @param {Db} db @returns {Promise<[User, null] | [null, Response]>} */
export async function apiUser(db) {
  const u = await getUser(db);
  if (!u) return [null, Response.json({ error: 'Sign in first.' }, { status: 401 })];
  return [u, null];
}
