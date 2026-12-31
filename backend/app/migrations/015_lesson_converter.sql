-- which version of the page reader saved a lesson; older wiki lessons can be fetched again
ALTER TABLE web_lesson ADD COLUMN converter INTEGER NOT NULL DEFAULT 1;
