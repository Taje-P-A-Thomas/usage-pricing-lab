// A throwaway copy of the shared tables for one test file, with its own table prefix, and two
// owned tables (notes, and tags under notes) to check ownership rules against.
// Runs only when DATABASE_URL points at a Postgres database; dbTest is test.skip otherwise.
import { test } from 'node:test';
import { register } from 'node:module';

register('./next-resolve.mjs', import.meta.url);

export const url = process.env.DATABASE_URL;
export const dbTest = url ? test : test.skip;

/**
 * @param {string} name short name for the prefix
 * @returns {Promise<{ db: import('../../src/db.js').Db, prefix: string, addUser: (email: string, extra?: { role?: string }) => Promise<number>, drop: () => Promise<void> }>}
 */
export async function makeTestDb(name) {
  const { createDb } = await import('../../src/db.js');
  const prefix = `${name}${process.pid}_`;
  const schema = `
CREATE TABLE IF NOT EXISTS ${prefix}notes (id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES ${prefix}users(id) ON DELETE CASCADE, body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ${prefix}tags (id SERIAL PRIMARY KEY, note_id INT NOT NULL REFERENCES ${prefix}notes(id) ON DELETE CASCADE, label TEXT NOT NULL);`;
  const db = createDb({
    app: `${name}-test-${process.pid}`,
    prefix,
    schema,
    seedUser: async (c, uid) => {
      await c.query(`INSERT INTO ${prefix}notes (user_id, body) VALUES ($1, 'demo note')`, [uid]);
    },
    owned: [
      { key: 'notes', label: 'Notes', table: `${prefix}notes` },
      {
        key: 'tags',
        label: 'Tags',
        table: `${prefix}tags`,
        via: { column: 'note_id', parent: `${prefix}notes` },
      },
    ],
  });
  await db.ready();
  /** @param {string} email @param {{ role?: string }} [extra] */
  const addUser = async (email, extra = {}) =>
    (
      await db.one(
        `INSERT INTO ${db.T.users} (email, name, pass_hash, role) VALUES ($1, $2, 'x', $3) RETURNING id`,
        [email, email.split('@')[0], extra.role || 'member'],
      )
    ).id;
  const drop = () =>
    db
      .q(
        `DROP TABLE IF EXISTS ${prefix}tags, ${prefix}notes, ${prefix}activity, ${prefix}login_attempts, ${prefix}sessions, ${prefix}users CASCADE`,
      )
      .then(() => {});
  return { db, prefix, addUser, drop };
}
