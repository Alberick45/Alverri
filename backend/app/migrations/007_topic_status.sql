-- 007_topic_status.sql : topic status lives in the database; imports remember what they created
ALTER TABLE topic ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE import_batch ADD COLUMN created_json TEXT NOT NULL DEFAULT '{}';
