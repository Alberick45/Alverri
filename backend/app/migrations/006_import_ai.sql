-- 006_import_ai.sql
PRAGMA foreign_keys = ON;

ALTER TABLE topic ADD COLUMN level TEXT;

CREATE TABLE IF NOT EXISTS import_batch (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_ai TEXT NOT NULL DEFAULT '',
  use_type TEXT NOT NULL DEFAULT '',
  scope TEXT NOT NULL DEFAULT '',
  topic_focus TEXT NOT NULL DEFAULT '',
  prompt_text TEXT NOT NULL DEFAULT '',
  raw_text TEXT NOT NULL DEFAULT '',
  raw_hash TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'reviewed',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  undone_at TEXT
);

CREATE TABLE IF NOT EXISTS topic_note (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL REFERENCES topic(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  source_label TEXT NOT NULL DEFAULT 'from AI, unchecked',
  import_batch_id INTEGER REFERENCES import_batch(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS topic_question (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL REFERENCES topic(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  answer TEXT NOT NULL DEFAULT '',
  source_label TEXT NOT NULL DEFAULT 'from AI, unchecked',
  import_batch_id INTEGER REFERENCES import_batch(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS topic_link_ref (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL REFERENCES topic(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  why TEXT NOT NULL DEFAULT '',
  source_label TEXT NOT NULL DEFAULT 'from AI, unchecked',
  import_batch_id INTEGER REFERENCES import_batch(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS topic_research_item (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL REFERENCES topic(id) ON DELETE CASCADE,
  question TEXT NOT NULL DEFAULT '',
  finding TEXT NOT NULL DEFAULT '',
  source_text TEXT NOT NULL DEFAULT '',
  source_label TEXT NOT NULL DEFAULT 'from AI, unchecked',
  import_batch_id INTEGER REFERENCES import_batch(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_topic_note_topic ON topic_note(topic_id);
CREATE INDEX IF NOT EXISTS idx_topic_question_topic ON topic_question(topic_id);
CREATE INDEX IF NOT EXISTS idx_topic_link_ref_topic ON topic_link_ref(topic_id);
CREATE INDEX IF NOT EXISTS idx_topic_research_topic ON topic_research_item(topic_id);
CREATE INDEX IF NOT EXISTS idx_import_batch_hash ON import_batch(raw_hash);
