// Server-side session handling: httpOnly cookie + sessions table.
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { randomBytes } from 'node:crypto';
import { hashPassword } from './password.js';
import { checkSignIn, clientIp } from './login-limit.js';

/** @typedef {import('./db.js').Db} Db */
/**
 * The signed-in person.
 * @typedef {{ id: number, email: string, name: string, is_demo: boolean }} User
 */
/** What a sign-in or sign-up form shows after it is sent: nothing yet, or what went wrong. */
/** @typedef {{ error: string } | null | undefined} AuthState */
/**
 * @typedef {object} AuthActions
 * @property {(prev: AuthState, fd: FormData) => Promise<AuthState>} login
 * @property {(prev: AuthState, fd: FormData) => Promise<AuthState>} signup
 * @property {() => Promise<void>} demo
 * @property {() => Promise<void>} logout
 * @property {() => Promise<void>} resetDemo
 */

const DAYS = 30;
/** @param {Db} db */
const cname = (db) => `${db.app}_sid`;

/** @param {Db} db @returns {Promise<User | null>} */
export async function getUser(db) {
  const sid = (await cookies()).get(cname(db))?.value;
  if (!sid) return null;
  const u = await db.one(
    `SELECT u.id, u.email, u.name, u.is_demo, (u.is_demo AND u.created_at < now() - interval '24 hours') AS demo_stale
     FROM ${db.T.sessions} s JOIN ${db.T.users} u ON u.id = s.user_id
     WHERE s.id = $1 AND s.expires_at > now()`,
    [sid],
  );
  // A returning demo visitor gets the daily rebuild too, so "today" and "overdue" stay meaningful.
  if (u?.demo_stale) await db.ensureDemo();
  if (u) delete u.demo_stale;
  return u;
}
/** The signed-in person, or a redirect to the sign-in page. @param {Db} db @returns {Promise<User>} */
export async function requireUser(db) {
  const u = await getUser(db);
  if (!u) redirect('/login');
  return u;
}
/** @param {Db} db @param {number} userId */
async function startSession(db, userId) {
  const sid = randomBytes(32).toString('hex');
  if (Math.random() < 0.05) await db.q(`DELETE FROM ${db.T.sessions} WHERE expires_at < now()`);
  await db.q(
    `INSERT INTO ${db.T.sessions} (id, user_id, expires_at) VALUES ($1, $2, now() + interval '${DAYS} days')`,
    [sid, userId],
  );
  (await cookies()).set(cname(db), sid, {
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

/** @param {Db} db @returns {AuthActions} */
export function makeAuthActions(db) {
  return {
    async login(_prev, fd) {
      const email = clean(fd.get('email')).toLowerCase();
      const password = String(fd.get('password') || '');
      // Failed tries are limited per email and per IP address (see login-limit.js).
      const ip = clientIp(await headers());
      const r = await checkSignIn(db, { email, password, ip });
      if (r.error !== undefined) return { error: r.error };
      await startSession(db, r.userId);
      redirect('/');
    },
    async signup(_prev, fd) {
      const email = clean(fd.get('email')).toLowerCase();
      const name = clean(fd.get('name'), 80) || email.split('@')[0];
      const pw = String(fd.get('password') || '');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
        return { error: 'Enter a valid email address.' };
      if (pw.length < 8) return { error: 'Use a password of at least 8 characters.' };
      if (await db.one(`SELECT 1 FROM ${db.T.users} WHERE email = $1`, [email]))
        return { error: 'An account with that email already exists. Sign in instead.' };
      const hash = await hashPassword(pw);
      const id = await db.tx(async (c) => {
        /** @type {{ rows: { id: number }[] }} */
        const r = await c.query(
          `INSERT INTO ${db.T.users} (email, name, pass_hash) VALUES ($1, $2, $3) RETURNING id`,
          [email, name, hash],
        );
        if (fd.get('sample') === 'on') await db.seedUser(c, r.rows[0].id, { demo: false });
        return r.rows[0].id;
      });
      await startSession(db, id);
      redirect('/');
    },
    async demo() {
      await startSession(db, await db.ensureDemo());
      redirect('/');
    },
    async logout() {
      const jar = await cookies();
      const sid = jar.get(cname(db))?.value;
      if (sid) await db.q(`DELETE FROM ${db.T.sessions} WHERE id = $1`, [sid]);
      jar.delete(cname(db));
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
