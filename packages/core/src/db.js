// Shared Postgres access. Each app calls createDb() once in lib/db.js.
// Uses DATABASE_URL (on Vercel with Neon, use Neon's pooled connection string). POSTGRES_URL also works,
// since some Vercel database integrations set that name instead.
import pg from 'pg';
import { coreSchema } from './schema.js';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/**
 * Connection settings for a database URL.
 * - A local database (localhost / 127.0.0.1, as in tests and CI) connects without TLS.
 * - `sslmode=disable` in the URL also connects without TLS, for a private database you trust.
 * - Anything else (Neon and other hosted Postgres) uses TLS with the server's certificate checked,
 *   so nobody in between can pose as the database. Neon's certificates are publicly trusted, so no
 *   extra certificate file is needed. The sslmode in the URL is taken out, because pg would otherwise
 *   let it replace these settings.
 * @param {string} url
 * @returns {{ connectionString: string, ssl: false | { rejectUnauthorized: true } }}
 */
export function poolConfig(url) {
  /** @type {URL | null} */
  let parsed = null;
  try {
    parsed = new URL(url);
  } catch {
    // Not a URL (for example a key=value string): leave it to pg as written.
  }
  const mode = parsed ? parsed.searchParams.get('sslmode') : null;
  const local = parsed
    ? LOCAL_HOSTS.has(parsed.hostname)
    : /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  if (local || mode === 'disable') return { connectionString: url, ssl: false };
  if (parsed && mode !== null) {
    parsed.searchParams.delete('sslmode');
    return { connectionString: parsed.toString(), ssl: { rejectUnauthorized: true } };
  }
  return { connectionString: url, ssl: { rejectUnauthorized: true } };
}

/** @typedef {import('pg').PoolClient} PgClient */
/**
 * Fills a new account with sample records, inside the transaction that created it.
 * @typedef {(c: PgClient, userId: number, opt: { demo: boolean }) => Promise<void>} SeedUser
 */
/**
 * One of an app's tables that holds a person's own records, for "Download my data", the admin
 * view's record counts and its data-health checks. A table without a user_id column names the
 * owned table it hangs off (`via`), such as remediation actions under an assessment.
 * @typedef {object} OwnedTable
 * @property {string} key short name used in the export link, such as `orgs`
 * @property {string} label what the account page calls it, such as `Organisations`
 * @property {string} table the table, such as `dpa_orgs`
 * @property {{ column: string, parent: string }} [via] the column that points at an owned parent table
 * @property {string} [order] the column to sort a download by (default `id`)
 */
/**
 * An app's database: its table names, query helpers and the shared demo account.
 * Rows come back as pg returns them; each app's lib/db.js says what its queries return.
 * @typedef {object} Db
 * @property {string} app
 * @property {{ users: string, sessions: string, attempts: string, activity: string }} T
 * @property {(text: string, params?: unknown[]) => Promise<any[]>} q runs a query once the tables are ready
 * @property {(text: string, params?: unknown[]) => Promise<any>} one the first row, or null
 * @property {<R>(fn: (c: PgClient) => Promise<R>) => Promise<R>} tx runs fn inside one transaction
 * @property {() => Promise<void>} ready
 * @property {SeedUser} seedUser
 * @property {() => Promise<number>} ensureDemo the demo account's id, rebuilt when a day old
 * @property {OwnedTable[]} owned the tables that hold each person's own records
 */

/**
 * @param {{ app: string, prefix: string, schema: string, seedUser: SeedUser, owned?: OwnedTable[] }} opts
 * @returns {Db}
 */
export function createDb({ app, prefix, schema, seedUser, owned = [] }) {
  // Every table is prefixed, so all apps can share one database if needed.
  const T = {
    users: `${prefix}users`,
    sessions: `${prefix}sessions`,
    attempts: `${prefix}login_attempts`,
    activity: `${prefix}activity`,
  };
  const g = /** @type {typeof globalThis & Record<string, Db | undefined>} */ (globalThis);
  const key = `__pillar_${app}`;
  const known = g[key];
  if (known) return known;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  const pool = url
    ? new pg.Pool({
        ...poolConfig(url),
        // Serverless: each function instance keeps only a few connections and lets idle ones go, and the first
        // query after Neon has scaled to zero can take a few seconds while the database wakes.
        max: 3,
        idleTimeoutMillis: 10_000,
        connectionTimeoutMillis: 20_000,
      })
    : null;
  /** @type {Promise<void> | null} */
  let readyP = null;

  // Creates and seeds the shared demo account if it is missing. Runs at start-up and again
  // if someone deleted the demo account while the server was running.
  /** @param {PgClient} c @returns {Promise<number>} */
  async function ensureDemoIn(c) {
    const { rows } = await c.query(`SELECT id FROM ${T.users} WHERE is_demo LIMIT 1`);
    if (rows.length) return rows[0].id;
    const { hashPassword } = await import('./password.js');
    const u = await c.query(
      `INSERT INTO ${T.users} (email, name, pass_hash, is_demo) VALUES ($1, 'Demo visitor', $2, TRUE) RETURNING id`,
      [`demo@${app}.demo`, await hashPassword(crypto.randomUUID())],
    );
    await seedUser(c, u.rows[0].id, { demo: true });
    return u.rows[0].id;
  }
  // The demo's sample data is dated relative to the day it was made, so rebuild it once it is a day old.
  // That keeps "today", "this month" and "overdue" meaningful for every visitor.
  const DEMO_MAX_AGE_H = 24;
  /** @returns {Promise<number>} */
  async function ensureDemo() {
    await ready();
    const r = await one(
      `SELECT id, created_at < now() - make_interval(hours => $1) AS stale FROM ${T.users} WHERE is_demo LIMIT 1`,
      [DEMO_MAX_AGE_H],
    );
    if (r && !r.stale) return r.id;
    return tx(async (c) => {
      await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [app]);
      const cur = (
        await c.query(
          `SELECT id, email, created_at < now() - make_interval(hours => $1) AS stale FROM ${T.users} WHERE is_demo LIMIT 1`,
          [DEMO_MAX_AGE_H],
        )
      ).rows[0];
      if (!cur) return ensureDemoIn(c);
      if (!cur.stale) return cur.id;
      const { hashPassword } = await import('./password.js');
      // Keep visitors' demo sessions so anyone already inside simply sees the fresh data.
      const keep = (
        await c.query(`SELECT id, expires_at FROM ${T.sessions} WHERE user_id = $1`, [cur.id])
      ).rows;
      await c.query(`DELETE FROM ${T.users} WHERE id = $1`, [cur.id]);
      await c.query(
        `INSERT INTO ${T.users} (id, email, name, pass_hash, is_demo) VALUES ($1, $2, 'Demo visitor', $3, TRUE)`,
        [cur.id, cur.email, await hashPassword(crypto.randomUUID())],
      );
      for (const k of keep)
        await c.query(`INSERT INTO ${T.sessions} (id, user_id, expires_at) VALUES ($1, $2, $3)`, [
          k.id,
          cur.id,
          k.expires_at,
        ]);
      await seedUser(c, cur.id, { demo: true });
      return cur.id;
    });
  }
  /** @returns {Promise<void>} */
  async function init() {
    if (!pool)
      throw new Error(
        'No database configured. Set DATABASE_URL to your Postgres (Neon) connection string.',
      );
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [app]);
      await c.query(coreSchema(prefix));
      await c.query(schema);
      await ensureDemoIn(c);
      await c.query('COMMIT');
    } catch (e) {
      try {
        await c.query('ROLLBACK');
      } catch {}
      readyP = null;
      throw e;
    } finally {
      c.release();
    }
  }
  const ready = () => (readyP ||= init());

  /**
   * Runs a query once the tables are ready.
   * @param {string} text
   * @param {unknown[]} [params]
   * @returns {Promise<any[]>} the rows
   */
  async function q(text, params = []) {
    await ready();
    // ready() has thrown already when there is no pool.
    return (await /** @type {pg.Pool} */ (pool).query(text, params)).rows;
  }
  /**
   * Like q(), for one row.
   * @param {string} text
   * @param {unknown[]} [params]
   * @returns {Promise<any>} the first row, or null
   */
  async function one(text, params = []) {
    return (await q(text, params))[0] || null;
  }
  /**
   * @template R
   * @param {(c: PgClient) => Promise<R>} fn
   * @returns {Promise<R>}
   */
  async function tx(fn) {
    await ready();
    const c = await /** @type {pg.Pool} */ (pool).connect();
    try {
      await c.query('BEGIN');
      const r = await fn(c);
      await c.query('COMMIT');
      return r;
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    } finally {
      c.release();
    }
  }
  /** @type {Db} */
  const db = { app, T, q, one, tx, ready, seedUser, ensureDemo, owned };
  g[key] = db;
  return db;
}
