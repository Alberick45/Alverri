-- 004_course_file_management.sql
PRAGMA foreign_keys = ON;

ALTER TABLE course ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE resource ADD COLUMN status TEXT NOT NULL DEFAULT 'active';

CREATE TABLE IF NOT EXISTS course_resource (
  course_id INTEGER NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  resource_id INTEGER NOT NULL REFERENCES resource(id) ON DELETE CASCADE,
  PRIMARY KEY (course_id, resource_id)
);

CREATE INDEX IF NOT EXISTS idx_course_resource_course ON course_resource(course_id);
