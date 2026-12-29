-- sources that came from an AI answer, until the user confirms they exist
ALTER TABLE research_source ADD COLUMN unchecked INTEGER NOT NULL DEFAULT 0;
