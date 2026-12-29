-- 012 : lessons fetched from the web, and topics the user picked for a day
CREATE TABLE IF NOT EXISTS web_lesson (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL REFERENCES topic(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('article', 'qa')),
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  site TEXT NOT NULL,
  licence TEXT NOT NULL,
  question TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0,
  fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (topic_id, url)
);

CREATE TABLE IF NOT EXISTS web_topic (
  topic_id INTEGER PRIMARY KEY REFERENCES topic(id) ON DELETE CASCADE,
  checked_on TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS web_setting (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

ALTER TABLE activity ADD COLUMN picked INTEGER NOT NULL DEFAULT 0;
