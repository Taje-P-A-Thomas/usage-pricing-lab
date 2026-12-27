// End-to-end smoke check: starts the built app with `next start`, signs in to the demo account through
// the real server action, then opens every page and checks none of them errors.
// Needs `npm run build` first and DATABASE_URL pointing at an empty Postgres database (CI uses a
// throwaway Postgres container). Without them the checks are skipped.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = fileURLToPath(new URL('..', import.meta.url));
const port = process.env.SMOKE_PORT || '3999';
const base = `http://localhost:${port}`;
const skip = !process.env.DATABASE_URL
  ? 'set DATABASE_URL to a Postgres database to run the smoke test'
  : !existsSync(path.join(appDir, '.next', 'BUILD_ID'))
    ? 'run `npm run build` first'
    : false;

// Pages come from the app folder. Route groups like (app) don't appear in the URL; pages with a
// [param] are opened through the first link to them found on the other pages.
/**
 * @param {string} dir
 * @param {string[]} [parts]
 * @returns {string[]}
 */
function findPages(dir, parts = []) {
  /** @type {string[]} */
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory() && !e.name.startsWith('_') && e.name !== 'api') {
      const seg = /^\(.*\)$/.test(e.name) ? [] : [e.name];
      out.push(...findPages(path.join(dir, e.name), [...parts, ...seg]));
    } else if (e.name === 'page.jsx' || e.name === 'page.js') {
      out.push('/' + parts.join('/'));
    }
  }
  return out;
}
const pages = findPages(path.join(appDir, 'app')).filter((p) => p !== '/login');
const fixed = pages.filter((p) => !p.includes('['));
const dynamic = pages.filter((p) => p.includes('['));

/** @type {import('node:child_process').ChildProcess | undefined} */
let server;
let log = '';
let cookie = '';
const sleep = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

before(async () => {
  if (skip) return;
  const require = createRequire(path.join(appDir, 'package.json'));
  server = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '-p', port], {
    cwd: appDir,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout?.on('data', (d) => (log += d));
  server.stderr?.on('data', (d) => (log += d));
  for (let i = 0; i < 120; i++) {
    try {
      await fetch(base + '/api/health');
      return;
    } catch {
      await sleep(250);
    }
  }
  throw new Error('The app did not start:\n' + log);
});

after(async () => {
  if (!server) return;
  server.kill('SIGTERM');
  await sleep(400);
});

test('smoke', { skip }, async (t) => {
  await t.test('health check connects to the database', async () => {
    const h = await (await fetch(base + '/api/health')).json();
    assert.equal(h.ok, true, JSON.stringify(h));
  });

  await t.test('demo sign-in sets a session cookie', async () => {
    const login = await (await fetch(base + '/login')).text();
    const ids = [...login.matchAll(/name="\$ACTION_ID_([^"]+)"/g)].map((m) => m[1]);
    assert.ok(ids.length, 'no sign-in form on /login');
    const fd = new FormData();
    fd.append(`$ACTION_ID_${ids[ids.length - 1]}`, '');
    const r = await fetch(base + '/login', { method: 'POST', body: fd, redirect: 'manual' });
    cookie = (r.headers.get('set-cookie') || '').split(';')[0];
    assert.ok(cookie, 'no session cookie after the demo sign-in');
  });

  /** @type {Set<string>} */
  const links = new Set();
  const open = async (/** @type {string} */ p) => {
    const res = await fetch(base + p, { headers: { cookie }, redirect: 'manual' });
    const html = await res.text();
    for (const m of html.matchAll(/href="(\/[^"#?]*)/g)) links.add(m[1]);
    assert.equal(res.status, 200, `${p} answered ${res.status}`);
    assert.doesNotMatch(html, /Application error|Internal Server Error/, `${p} shows an error`);
  };
  for (const p of fixed) await t.test(`opens ${p}`, () => open(p));
  for (const p of dynamic) {
    const re = new RegExp('^' + p.replace(/\[[^\]]+\]/g, '[^/]+') + '$');
    const target = [...links].find((l) => re.test(l));
    await t.test(`opens ${p}`, { skip: target ? false : 'no link to it on the other pages' }, () =>
      open(/** @type {string} */ (target)),
    );
  }

  await t.test('server log has no errors', () => {
    const errs = log.split('\n').filter((l) => /error|⨯/i.test(l) && !/Missing `origin`/.test(l));
    assert.deepEqual(errs, []);
  });
});
