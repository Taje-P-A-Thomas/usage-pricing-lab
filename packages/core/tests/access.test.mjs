// Who may open the owner view, and the plain-language log lines for API changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accessOf, ownerEmails } from '../src/access.js';
import { describeChange } from '../src/activity.js';
import { register } from 'node:module';

register('./helpers/next-resolve.mjs', import.meta.url);
const { tokenHash } = await import('../src/auth.js');

test('ADMIN_EMAILS (or OWNER_EMAILS) lists owners, trimmed and lower-cased', () => {
  assert.deepEqual(ownerEmails({ ADMIN_EMAILS: ' Ana@Example.com, bo@example.com ,' }), [
    'ana@example.com',
    'bo@example.com',
  ]);
  assert.deepEqual(ownerEmails({ OWNER_EMAILS: 'cy@example.com' }), ['cy@example.com']);
  assert.deepEqual(ownerEmails({}), []);
});

test('owners by role or by email; the demo gets the read-only view; members get none', () => {
  const env = { ADMIN_EMAILS: 'boss@example.com' };
  const u = (/** @type {object} */ o) => ({ email: 'm@example.com', is_demo: false, ...o });
  assert.equal(accessOf(u({ role: 'owner' }), env), 'owner');
  assert.equal(accessOf(u({ email: 'Boss@example.com', role: 'member' }), env), 'owner');
  assert.equal(accessOf(u({ role: 'member' }), env), null);
  assert.equal(accessOf(u({ is_demo: true, email: 'boss@example.com' }), env), 'demo');
  assert.equal(accessOf(null, env), null);
});

test('API changes read as plain words, with the parent record as detail', () => {
  assert.deepEqual(describeChange('PATCH', '/api/stalls/12'), {
    action: 'Updated stall 12',
    detail: '',
  });
  assert.deepEqual(describeChange('POST', '/api/hubs/3/drop'), {
    action: 'Dropped a parcel at hub 3',
    detail: '',
  });
  assert.deepEqual(describeChange('DELETE', '/api/assessments/7'), {
    action: 'Deleted assessment 7',
    detail: '',
  });
  assert.deepEqual(describeChange('POST', '/api/events/4/tiers'), {
    action: 'Created tier',
    detail: 'event 4',
  });
  assert.equal(describeChange('POST', '/api/audit/clear').action, 'Cleared audit');
  assert.equal(describeChange('POST', '/api/orders/5/refund').action, 'Refunded order 5');
  assert.equal(describeChange('PUT', '/api/canvas').action, 'Saved canvas');
  assert.equal(describeChange('PATCH', '/api/queries/9').action, 'Updated query 9');
  assert.equal(describeChange('POST', '/api/checkin').action, 'Checked in a ticket');
  assert.equal(
    describeChange('DELETE', '/api/gw/orders/2').action,
    'Sent a test request through the gateway',
  );
});

test('sessions store a SHA-256 hash of the token, never the token', () => {
  const t = 'a'.repeat(64);
  assert.equal(tokenHash(t).length, 64);
  assert.notEqual(tokenHash(t), t);
  assert.equal(tokenHash(t), tokenHash(t));
});
