-- 002_library.sql
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS library_folder (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL UNIQUE,
  added_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS resource_index (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  resource_id INTEGER NOT NULL UNIQUE REFERENCES resource(id) ON DELETE CASCADE,
  folder_id INTEGER NOT NULL REFERENCES library_folder(id) ON DELETE CASCADE,
  mtime_ns INTEGER NOT NULL DEFAULT 0,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'indexed',
  indexed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS resource_chunk (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  resource_id INTEGER NOT NULL REFERENCES resource(id) ON DELETE CASCADE,
  page_or_section TEXT NOT NULL DEFAULT '',
  chunk_index INTEGER NOT NULL DEFAULT 0,
  text TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_resource_chunk_resource ON resource_chunk(resource_id);

CREATE TABLE IF NOT EXISTS topic_resource (
  topic_id INTEGER NOT NULL REFERENCES topic(id) ON DELETE CASCADE,
  resource_id INTEGER NOT NULL REFERENCES resource(id) ON DELETE CASCADE,
  PRIMARY KEY (topic_id, resource_id)
);

CREATE VIRTUAL TABLE IF NOT EXISTS resource_fts USING fts5(
  text,
  title,
  path_or_url,
  page_or_section,
  resource_id UNINDEXED,
  chunk_id UNINDEXED
);
