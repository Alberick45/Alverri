-- 003_study.sql
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS topic_progress (
  topic_id INTEGER PRIMARY KEY REFERENCES topic(id) ON DELETE CASCADE,
  mastery REAL NOT NULL DEFAULT 0,
  next_review_date TEXT,
  last_seen TEXT,
  attempts_count INTEGER NOT NULL DEFAULT 0
);
