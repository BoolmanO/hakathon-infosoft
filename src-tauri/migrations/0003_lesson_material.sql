ALTER TABLE lessons ADD COLUMN content_format TEXT NOT NULL DEFAULT 'markdown'
    CHECK (content_format IN ('markdown', 'text'));
ALTER TABLE lessons ADD COLUMN theses_json TEXT
    CHECK (theses_json IS NULL OR json_valid(theses_json));
