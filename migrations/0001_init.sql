CREATE TABLE channel_settings (
  channel_id TEXT PRIMARY KEY,
  threshold  INTEGER NOT NULL,
  enabled    INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE nudged_threads (
  id         TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL,
  thread_ts  TEXT NOT NULL,
  expire_ts  INTEGER NOT NULL
);

CREATE INDEX nudged_threads_expire_ts ON nudged_threads (expire_ts);
