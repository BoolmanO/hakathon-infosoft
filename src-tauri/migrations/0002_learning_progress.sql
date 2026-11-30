CREATE TABLE learning_revisions (
    course_id TEXT PRIMARY KEY REFERENCES courses(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK (revision > 0)
);

CREATE TABLE assessment_attempts (
    id TEXT PRIMARY KEY,
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    assessment_id TEXT NOT NULL,
    result_json TEXT NOT NULL CHECK (json_valid(result_json))
);

CREATE INDEX assessment_attempts_by_course ON assessment_attempts(course_id, assessment_id);
CREATE INDEX flashcards_by_course_due ON flashcards(course_id, due_at);
CREATE INDEX review_logs_by_card ON review_logs(card_id);

ALTER TABLE flashcards ADD COLUMN module_id TEXT REFERENCES modules(id) ON DELETE SET NULL;
ALTER TABLE flashcards ADD COLUMN created_at TEXT;
ALTER TABLE flashcards ADD COLUMN learning_steps INTEGER NOT NULL DEFAULT 0;
ALTER TABLE review_logs ADD COLUMN next_due_at TEXT;
