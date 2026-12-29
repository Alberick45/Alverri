-- 008 : where a topic sits in a file, per-topic practice ticks, research boards
CREATE TABLE IF NOT EXISTS topic_source (
  topic_id INTEGER NOT NULL REFERENCES topic(id) ON DELETE CASCADE,
  resource_id INTEGER NOT NULL REFERENCES resource(id) ON DELETE CASCADE,
  page_from INTEGER NOT NULL,
  page_to INTEGER NOT NULL,
  PRIMARY KEY (topic_id, resource_id)
);

CREATE TABLE IF NOT EXISTS practice_check (
  topic_id INTEGER NOT NULL REFERENCES topic(id) ON DELETE CASCADE,
  item TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  custom INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (topic_id, item)
);

CREATE TABLE IF NOT EXISTS research_board (
  topic_id INTEGER PRIMARY KEY REFERENCES topic(id) ON DELETE CASCADE,
  question TEXT NOT NULL DEFAULT '',
  draft TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS research_source (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL REFERENCES topic(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  authors TEXT NOT NULL DEFAULT '',
  year TEXT NOT NULL DEFAULT '',
  venue TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  doi TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS research_finding (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL REFERENCES topic(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  source_id INTEGER REFERENCES research_source(id) ON DELETE SET NULL
);
