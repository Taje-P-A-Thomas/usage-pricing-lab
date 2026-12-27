import { test } from 'node:test';
import assert from 'node:assert/strict';
import { poolConfig } from '../src/db.js';

const VERIFY = { rejectUnauthorized: true };

test('a hosted database (Neon) is reached over TLS with its certificate checked', () => {
  const url = 'postgresql://u:p@ep-cool-1234-pooler.us-east-2.aws.neon.tech/neondb';
  assert.deepEqual(poolConfig(url), { connectionString: url, ssl: VERIFY });
});

test("sslmode is taken out of the URL so pg can't switch the certificate check off", () => {
  for (const mode of ['require', 'prefer', 'no-verify', 'verify-full']) {
    const cfg = poolConfig(
      `postgresql://u:p@db.example.com/app?sslmode=${mode}&channel_binding=require`,
    );
    assert.deepEqual(cfg.ssl, VERIFY, mode);
    assert.equal(
      cfg.connectionString,
      'postgresql://u:p@db.example.com/app?channel_binding=require',
    );
  }
});

test('a local database (tests, CI) connects without TLS', () => {
  for (const url of [
    'postgres://app:app@localhost:5432/app',
    'postgres://app:app@127.0.0.1/app?sslmode=require',
    'postgres://app:app@[::1]:5432/app',
  ])
    assert.equal(poolConfig(url).ssl, false, url);
});

test('sslmode=disable is respected for a trusted private database', () => {
  const url = 'postgres://u:p@10.0.0.5/app?sslmode=disable';
  assert.deepEqual(poolConfig(url), { connectionString: url, ssl: false });
});

test('a connection string that is not a URL is passed through with TLS checked', () => {
  const url = 'host=db.example.com user=u dbname=app';
  assert.deepEqual(poolConfig(url), { connectionString: url, ssl: VERIFY });
});
