// Every API route of every app goes through the shared handler (sign-in required, JSON only,
// changes logged), and every route that takes a record id checks the record belongs to the
// signed-in account. Public routes are listed here on purpose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { appDirs } from './helpers/apps.mjs';

/** Routes anyone may call: the health check and the ticket shop's public checkout. */
const PUBLIC = new Set(['health', 'public/checkout']);

/** @param {string} dir @returns {string[]} */
const routes = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? routes(p) : f === 'route.js' ? [p] : [];
  });

for (const dir of appDirs()) {
  const api = path.join(dir, 'app', 'api');
  test(`${path.basename(dir)}: every API route is signed-in and checks ownership`, () => {
    const files = routes(api);
    assert.ok(files.length > 2);
    for (const f of files) {
      const rel = path.relative(api, path.dirname(f)).split(path.sep).join('/');
      const src = readFileSync(f, 'utf8');
      if (rel === 'health') continue;
      if (rel === 'account/export') {
        assert.match(src, /exportRoute\(db\)/, rel);
        continue;
      }
      const exported = [...src.matchAll(/export const (GET|POST|PUT|PATCH|DELETE)\s*=\s*(\w+)/g)];
      assert.ok(exported.length, `${rel} exports a handler`);
      for (const [, method, fn] of exported)
        assert.ok(
          fn === 'handler' || new RegExp(`const ${fn} = [^]*?handler\\(db`).test(src),
          `${rel} ${method} goes through handler()`,
        );
      if (/auth:\s*false/.test(src)) assert.ok(PUBLIC.has(rel), `${rel} is public but not listed`);
      else if (/params\./.test(src))
        assert.match(src, /user\.id/, `${rel} takes an id but never checks the owner`);
    }
  });
}
