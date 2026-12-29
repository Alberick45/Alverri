-- 005_topic_materials.sql
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS topic_material (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CHECK (type IN ('read','watch','practice','note','file','image','link')),
  title TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  file_path TEXT NOT NULL DEFAULT '',
  why TEXT NOT NULL DEFAULT '',
  useful INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'unread',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS topic_material_link (
  topic_id INTEGER NOT NULL REFERENCES topic(id) ON DELETE CASCADE,
  material_id INTEGER NOT NULL REFERENCES topic_material(id) ON DELETE CASCADE,
  PRIMARY KEY (topic_id, material_id)
);
