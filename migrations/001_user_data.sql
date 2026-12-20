-- 001: one row of state per Clerk user. This is the schema production already
-- has (it was created by scripts/init-db.mjs); the file exists so the schema is
-- in the repository as a numbered migration. Safe to run again.
-- Run by hand against the database, never from the build.
CREATE TABLE IF NOT EXISTS user_data (
  user_id    TEXT PRIMARY KEY,
  data       JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS user_data_updated_at_idx ON user_data (updated_at DESC);
