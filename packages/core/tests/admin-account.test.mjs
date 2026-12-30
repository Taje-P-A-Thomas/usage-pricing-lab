// The owner view, "Download my data", account deletion and the activity log, against a real
// Postgres database (skipped without DATABASE_URL). Each person must only ever reach their own rows.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { dbTest, makeTestDb, url } from './helpers/test-db.mjs';

const { adminData, changeRole, countByUserSql, healthChecks, shownAs } =
  await import('../src/admin.js');
const { deleteAccountCheck, ownedRows, ownedRowsSql, rowsToCsv } =
  await import('../src/account.js');
const { activityFor, logActivity, pruneActivity, KEEP_PER_USER } =
  await import('../src/activity.js');

test('owned-table SQL refuses anything but plain table names', () => {
  assert.throws(
    () => countByUserSql({ key: 'x', label: 'X', table: 'x; DROP TABLE y' }),
    /Bad table/,
  );
  assert.throws(
    () => ownedRowsSql({ key: 'x', label: 'X', table: 'x', order: 'id desc' }),
    /Bad table/,
  );
  assert.match(
    ownedRowsSql({
      key: 't',
      label: 'T',
      table: 'tags',
      via: { column: 'note_id', parent: 'notes' },
    }),
    /JOIN notes p ON p\.id = x\.note_id WHERE p\.user_id = \$1/,
  );
});

test('the demo view hides every name and email but the demo account', () => {
  const ana = { id: 4, name: 'Ana', email: 'ana@example.com', is_demo: false };
  assert.deepEqual(shownAs(ana, true), { name: 'Member #4', email: null });
  assert.deepEqual(shownAs(ana, false), { name: 'Ana', email: 'ana@example.com' });
  assert.equal(shownAs({ ...ana, is_demo: true }, true).name, 'Demo visitor');
});

test('health checks turn amber when something needs a look, never red for normal states', () => {
  const ok = healthChecks({ pingMs: 40, demoAgeH: 2, expired: 3, lockouts: 0, failing: 1 });
  assert.deepEqual(
    ok.map((h) => h.status),
    ['ok', 'ok', 'ok', 'ok'],
  );
  const slow = healthChecks({ pingMs: 4000, demoAgeH: 30, expired: 900, lockouts: 2, failing: 5 });
  assert.deepEqual(
    slow.map((h) => h.status),
    ['warn', 'warn', 'warn', 'warn'],
  );
});

test('CSV downloads have one header row and JSON for nested values', () => {
  const csv = rowsToCsv([
    { id: 1, body: 'hi, there', meta: { a: 1 } },
    { id: 2, body: '=SUM(A1)', meta: null },
  ]);
  assert.equal(csv.split('\n')[0], 'id,body,meta');
  assert.match(csv, /"hi, there"/);
  assert.match(csv, /'=SUM\(A1\)/, 'formula-looking cells open as text');
  assert.match(csv, /"\{""a"":1\}"/);
  assert.equal(rowsToCsv([]), '');
});

/** @type {Awaited<ReturnType<typeof makeTestDb>>} */
let t;
/** @type {{ ana: number, bo: number, boss: number, demo: number }} */
const ids = { ana: 0, bo: 0, boss: 0, demo: 0 };
before(async () => {
  if (!url) return;
  t = await makeTestDb('adm');
  ids.ana = await t.addUser('ana@example.com');
  ids.bo = await t.addUser('bo@example.com');
  ids.boss = await t.addUser('boss@example.com', { role: 'owner' });
  ids.demo = (await t.db.one(`SELECT id FROM ${t.db.T.users} WHERE is_demo`)).id;
  for (const [uid, body] of [
    [ids.ana, 'ana 1'],
    [ids.ana, 'ana 2'],
    [ids.bo, 'bo private'],
  ]) {
    const n = await t.db.one(
      `INSERT INTO ${t.prefix}notes (user_id, body) VALUES ($1, $2) RETURNING id`,
      [uid, body],
    );
    await t.db.q(`INSERT INTO ${t.prefix}tags (note_id, label) VALUES ($1, $2)`, [
      n.id,
      `${body} tag`,
    ]);
  }
});
after(async () => {
  if (t) await t.drop();
});

/** @param {number} id @param {'owner' | 'demo' | null} access */
const asUser = (id, access, is_demo = false) => ({
  id,
  email: '',
  name: '',
  is_demo,
  role: access === 'owner' ? 'owner' : 'member',
  created_at: '',
  access,
});

dbTest("a download holds only that person's rows, also in tables under another table", async () => {
  const [notes, tags] = t.db.owned;
  const mine = await ownedRows(t.db, ids.ana, notes);
  assert.deepEqual(
    mine.map((r) => r.body),
    ['ana 1', 'ana 2'],
  );
  assert.ok(!('user_id' in mine[0]), 'the owner id is left out');
  const myTags = await ownedRows(t.db, ids.ana, tags);
  assert.deepEqual(
    myTags.map((r) => r.label),
    ['ana 1 tag', 'ana 2 tag'],
  );
  assert.deepEqual(
    (await ownedRows(t.db, ids.bo, tags)).map((r) => r.label),
    ['bo private tag'],
  );
});

dbTest('members get no owner view; the demo gets a masked one; owners see everything', async () => {
  assert.equal(await adminData(t.db, asUser(ids.ana, null)), null);
  const demo = await adminData(t.db, asUser(ids.demo, 'demo', true));
  assert.ok(demo);
  assert.equal(demo.access, 'demo');
  assert.ok(
    demo.users.every((u) => u.email === null),
    'no emails in the demo view',
  );
  assert.ok(demo.users.some((u) => u.name === `Member #${ids.ana}`));
  const own = await adminData(t.db, asUser(ids.boss, 'owner'));
  assert.ok(own);
  assert.equal(own.totals.accounts, 3);
  assert.ok(own.users.some((u) => u.email === 'ana@example.com'));
  const ana = own.users.find((u) => u.id === ids.ana);
  assert.equal(ana?.records, 4, 'two notes and two tags');
  assert.deepEqual(
    own.tables.map((x) => [x.label, x.rows]),
    [
      ['Notes', 4],
      ['Tags', 3],
    ],
  );
  assert.equal(own.health.length, 4);
});

dbTest('only an owner changes roles, never their own or the demo account', async () => {
  const role = async (/** @type {number} */ id) =>
    (await t.db.one(`SELECT role FROM ${t.db.T.users} WHERE id = $1`, [id])).role;
  assert.match(
    String((await changeRole(t.db, asUser(ids.ana, null), ids.bo, 'owner'))?.error),
    /Only an owner/,
  );
  assert.match(
    String((await changeRole(t.db, asUser(ids.demo, 'demo', true), ids.bo, 'owner'))?.error),
    /read-only/,
  );
  assert.match(
    String((await changeRole(t.db, asUser(ids.boss, 'owner'), ids.boss, 'member'))?.error),
    /your own/,
  );
  assert.match(
    String((await changeRole(t.db, asUser(ids.boss, 'owner'), ids.demo, 'owner'))?.error),
    /demo/,
  );
  assert.match(
    String((await changeRole(t.db, asUser(ids.boss, 'owner'), ids.bo, 'king'))?.error),
    /Unknown role/,
  );
  assert.equal(await role(ids.bo), 'member');
  assert.match(
    String((await changeRole(t.db, asUser(ids.boss, 'owner'), ids.bo, 'owner'))?.ok),
    /now an owner/,
  );
  assert.equal(await role(ids.bo), 'owner');
  // The database itself refuses roles that don't exist.
  await assert.rejects(t.db.q(`UPDATE ${t.db.T.users} SET role = 'king' WHERE id = $1`, [ids.bo]));
  await changeRole(t.db, asUser(ids.boss, 'owner'), ids.bo, 'member');
});

dbTest('the activity log keeps the newest entries per account', async () => {
  await logActivity(t.db, ids.ana, 'Signed in');
  await logActivity(t.db, ids.ana, 'Updated note 1');
  const feed = await activityFor(t.db, ids.ana);
  assert.deepEqual(
    feed.slice(0, 2).map((a) => a.action),
    ['Updated note 1', 'Signed in'],
  );
  assert.equal((await activityFor(t.db, ids.bo)).length, 0, "Bo doesn't see Ana's log");
  await t.db.q(
    `INSERT INTO ${t.db.T.activity} (user_id, action) SELECT $1, 'bulk ' || g FROM generate_series(1, $2) g`,
    [ids.ana, KEEP_PER_USER + 20],
  );
  await pruneActivity(t.db, ids.ana);
  const { n } = await t.db.one(
    `SELECT count(*)::int AS n FROM ${t.db.T.activity} WHERE user_id = $1`,
    [ids.ana],
  );
  assert.equal(n, KEEP_PER_USER);
});

dbTest(
  'deleting an account needs its email typed, never works for the demo, and takes its data',
  async () => {
    const ana = { ...asUser(ids.ana, null), email: 'ana@example.com' };
    assert.match(
      String((await deleteAccountCheck(t.db, ana, 'wrong@example.com'))?.error),
      /exactly/,
    );
    assert.match(
      String(
        (
          await deleteAccountCheck(
            t.db,
            { ...asUser(ids.demo, 'demo', true), email: 'd@x.demo' },
            'd@x.demo',
          )
        )?.error,
      ),
      /demo/,
    );
    assert.equal(await deleteAccountCheck(t.db, ana, ' ANA@example.com '), null);
    const left = await t.db.one(
      `SELECT (SELECT count(*)::int FROM ${t.prefix}notes WHERE user_id = $1) AS notes,
       (SELECT count(*)::int FROM ${t.db.T.activity} WHERE user_id = $1) AS log,
       (SELECT count(*)::int FROM ${t.prefix}notes) AS all_notes`,
      [ids.ana],
    );
    assert.deepEqual(left, { notes: 0, log: 0, all_notes: 2 }, "Bo's and the demo's notes stay");
  },
);
