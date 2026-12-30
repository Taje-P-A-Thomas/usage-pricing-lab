// The tables every app shares: accounts, sessions, sign-in attempt counters and the activity log.
// All statements are safe to run again on every start-up, so a live database picks up new columns
// without a separate migration step.
import { LOGIN_ATTEMPTS_SCHEMA } from './login-limit.js';

/** The roles an account can have. An owner sees the admin view; everyone else is a member. */
export const ROLES = /** @type {const} */ (['member', 'owner']);

/**
 * The shared tables for one app.
 * @param {string} p table prefix, such as `dpa_`
 * @returns {string} SQL
 */
export const coreSchema = (p) => `
CREATE TABLE IF NOT EXISTS ${p}users (
  id          SERIAL PRIMARY KEY,
  email       TEXT UNIQUE NOT NULL,
  name        TEXT NOT NULL,
  pass_hash   TEXT NOT NULL,
  is_demo     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE ${p}users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'member';
ALTER TABLE ${p}users ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;
DO $$ BEGIN
  ALTER TABLE ${p}users ADD CONSTRAINT ${p}users_role_chk CHECK (role IN (${ROLES.map((r) => `'${r}'`).join(', ')}));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
-- Sessions keep only the SHA-256 hash of each sign-in token; the token itself lives in the cookie.
CREATE TABLE IF NOT EXISTS ${p}sessions (
  id          TEXT PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES ${p}users(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS ${p}sessions_user_idx ON ${p}sessions(user_id);
-- What each account changed and when: sign-ins, saves and deletes (never passwords or tokens).
CREATE TABLE IF NOT EXISTS ${p}activity (
  id          BIGSERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES ${p}users(id) ON DELETE CASCADE,
  action      TEXT NOT NULL,
  detail      TEXT NOT NULL DEFAULT '',
  at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ${p}activity_user_idx ON ${p}activity(user_id, at DESC);
CREATE INDEX IF NOT EXISTS ${p}activity_at_idx ON ${p}activity(at DESC);
${LOGIN_ATTEMPTS_SCHEMA(p)}`;
