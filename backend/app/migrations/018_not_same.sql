CREATE TABLE IF NOT EXISTS not_same (
  kind TEXT NOT NULL,          -- 'course' or 'topic'
  low INTEGER NOT NULL,
  high INTEGER NOT NULL,
  PRIMARY KEY (kind, low, high)
);
