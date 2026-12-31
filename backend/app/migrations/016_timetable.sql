CREATE TABLE IF NOT EXISTS timetable_slot (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  weekday INTEGER NOT NULL,            -- 0 is Monday
  start TEXT NOT NULL,                 -- HH:MM
  minutes INTEGER NOT NULL,
  course_id INTEGER REFERENCES course(id) ON DELETE SET NULL,   -- what to learn then, if chosen
  topic_id INTEGER REFERENCES topic(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS course_test (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  date TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS planner_setting (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS plan_day (date TEXT PRIMARY KEY, offered_at TEXT NOT NULL, accepted INTEGER NOT NULL DEFAULT 0);
