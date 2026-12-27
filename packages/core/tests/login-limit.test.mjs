// The sign-in attempt limits. The pure parts always run; the database part runs when DATABASE_URL
// points at a Postgres database (CI's throwaway container) and is skipped otherwise.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  LIMITS,
  attemptKeys,
  checkSignIn,
  clientIp,
  lockFrom,
  lockMessage,
} from '../src/login-limit.js';

/** @param {Record<string, string>} o */
const hdrs = (o) => ({ get: (/** @type {string} */ k) => o[k] ?? null });

test('the IP address comes from x-real-ip, then the first x-forwarded-for entry', () => {
  assert.equal(
    clientIp(hdrs({ 'x-real-ip': '203.0.113.9', 'x-forwarded-for': '1.1.1.1' })),
    '203.0.113.9',
  );
  assert.equal(clientIp(hdrs({ 'x-forwarded-for': ' 198.51.100.4 , 10.0.0.1' })), '198.51.100.4');
  assert.equal(clientIp(hdrs({})), '');
});

test('attempts count against the account, and the IP address when known', () => {
  assert.deepEqual(attemptKeys('ana@example.com', '203.0.113.9'), [
    'acct:ana@example.com',
    'ip:203.0.113.9',
  ]);
  assert.deepEqual(attemptKeys('ana@example.com', ''), ['acct:ana@example.com']);
});

test('sign-in pauses once a counter reaches its limit inside the window', () => {
  /** @param {number} fails @param {number} secs_left */
  const acct = (fails, secs_left) => ({ key: 'acct:a@b.co', fails, secs_left });
  /** @param {number} fails @param {number} secs_left */
  const ip = (fails, secs_left) => ({ key: 'ip:1.2.3.4', fails, secs_left });
  assert.equal(lockFrom([]), null);
  assert.equal(lockFrom([acct(LIMITS.acct - 1, 600)]), null);
  assert.match(String(lockFrom([acct(LIMITS.acct, 600)])), /paused for 10 minutes/);
  assert.equal(lockFrom([acct(LIMITS.acct + 3, -5)]), null, 'window over');
  assert.equal(lockFrom([ip(LIMITS.acct, 600)]), null, 'an IP address may fail more often');
  assert.match(String(lockFrom([ip(LIMITS.ip, 30), acct(LIMITS.acct, 120)])), /2 minutes/);
});

test('the pause message is clear and never says 0 minutes', () => {
  assert.match(lockMessage(5), /paused for 1 minute\./);
  assert.match(lockMessage(61), /paused for 2 minutes\./);
  assert.match(lockMessage(900), /Too many sign-in attempts/);
});

const url = process.env.DATABASE_URL;
const dbTest = url ? test : test.skip;
/** @type {import('../src/db.js').Db} */
let db;
const prefix = `ll${process.pid}_`;

async function setup() {
  const { createDb } = await import('../src/db.js');
  const { hashPassword } = await import('../src/password.js');
  db = createDb({ app: `limit-test-${process.pid}`, prefix, schema: '', seedUser: async () => {} });
  const hash = await hashPassword('correct horse');
  await db.q(`INSERT INTO ${db.T.users} (email, name, pass_hash) VALUES ($1, 'Ana', $2)`, [
    'ana@example.com',
    hash,
  ]);
  const demo = await db.one(`SELECT email FROM ${db.T.users} WHERE is_demo`);
  return demo.email;
}

after(async () => {
  if (!db) return; // the database tests were skipped
  await db.q(
    `DROP TABLE IF EXISTS ${prefix}login_attempts, ${prefix}sessions, ${prefix}users CASCADE`,
  );
});

dbTest('5 wrong passwords lock the account; the right one works again later', async () => {
  await setup();
  const ip = '203.0.113.7';
  const good = { email: 'ana@example.com', password: 'correct horse', ip };
  const bad = { ...good, password: 'nope' };

  assert.deepEqual(Object.keys(await checkSignIn(db, good)), ['userId']);
  for (let i = 1; i < LIMITS.acct; i++)
    assert.equal(
      (await checkSignIn(db, bad)).error,
      'That email and password do not match an account.',
    );
  assert.match(
    String((await checkSignIn(db, bad)).error),
    /Too many sign-in attempts/,
    '5th failure',
  );
  assert.match(
    String((await checkSignIn(db, good)).error),
    /Too many sign-in attempts/,
    'locked even when right',
  );

  // Another account from another address is not affected.
  assert.match(
    String(
      (await checkSignIn(db, { email: 'bo@example.com', password: 'x', ip: '198.51.100.1' })).error,
    ),
    /do not match/,
  );

  // Once the window has passed, the right password works and clears the account's count.
  await db.q(`UPDATE ${db.T.attempts} SET first_at = now() - interval '16 minutes'`);
  assert.ok('userId' in (await checkSignIn(db, good)));
  const left = await db.q(`SELECT key FROM ${db.T.attempts} ORDER BY key`);
  assert.deepEqual(
    left.map((/** @type {{ key: string }} */ r) => r.key),
    ['acct:bo@example.com', 'ip:198.51.100.1', 'ip:203.0.113.7'],
  );
});

dbTest('one IP address guessing at many accounts is paused after 20 failures', async () => {
  await db.q(`DELETE FROM ${db.T.attempts}`);
  const ip = '192.0.2.50';
  for (let i = 0; i < LIMITS.ip; i++)
    await checkSignIn(db, { email: `user${i}@example.com`, password: 'guess', ip });
  const r = await checkSignIn(db, { email: 'ana@example.com', password: 'correct horse', ip });
  assert.match(String(r.error), /Too many sign-in attempts/);
  // The same person from another address still gets in.
  const other = await checkSignIn(db, {
    email: 'ana@example.com',
    password: 'correct horse',
    ip: '192.0.2.51',
  });
  assert.ok('userId' in other);
});

dbTest('the demo account cannot be signed in to with a password', async () => {
  const demoEmail = (await db.one(`SELECT email FROM ${db.T.users} WHERE is_demo`)).email;
  await db.q(`DELETE FROM ${db.T.attempts}`);
  const r = await checkSignIn(db, { email: demoEmail, password: 'anything', ip: '192.0.2.9' });
  assert.match(String(r.error), /do not match/);
});
