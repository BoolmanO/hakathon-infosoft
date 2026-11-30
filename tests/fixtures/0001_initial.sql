CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE courses (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    goal TEXT,
    status TEXT NOT NULL DEFAULT 'DRAFT',
    knowledge_profile_json TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE documents (
    id TEXT PRIMARY KEY,
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    file_type TEXT NOT NULL,
    total_chunks INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE document_chunks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    course_id TEXT NOT NULL,
    page_number INTEGER,
    content TEXT NOT NULL
);

CREATE VIRTUAL TABLE chunks_fts USING fts5(
    content,
    course_id UNINDEXED,
    document_id UNINDEXED,
    page_number UNINDEXED,
    content='document_chunks',
    content_rowid='id',
    tokenize='unicode61'
);

CREATE TRIGGER document_chunks_insert AFTER INSERT ON document_chunks BEGIN
    INSERT INTO chunks_fts (rowid, content, course_id, document_id, page_number)
    VALUES (new.id, new.content, new.course_id, new.document_id, new.page_number);
END;

CREATE TRIGGER document_chunks_delete AFTER DELETE ON document_chunks BEGIN
    INSERT INTO chunks_fts (chunks_fts, rowid, content, course_id, document_id, page_number)
    VALUES ('delete', old.id, old.content, old.course_id, old.document_id, old.page_number);
END;

CREATE TRIGGER document_chunks_update AFTER UPDATE ON document_chunks BEGIN
    INSERT INTO chunks_fts (chunks_fts, rowid, content, course_id, document_id, page_number)
    VALUES ('delete', old.id, old.content, old.course_id, old.document_id, old.page_number);
    INSERT INTO chunks_fts (rowid, content, course_id, document_id, page_number)
    VALUES (new.id, new.content, new.course_id, new.document_id, new.page_number);
END;

CREATE TABLE modules (
    id TEXT PRIMARY KEY,
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    order_index INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT
);

CREATE TABLE lessons (
    id TEXT PRIMARY KEY,
    module_id TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
    order_index INTEGER NOT NULL,
    title TEXT NOT NULL,
    objectives_json TEXT,
    status TEXT NOT NULL DEFAULT 'AVAILABLE',
    content_md TEXT,
    citations_json TEXT,
    quiz_json TEXT,
    quiz_score INTEGER
);

CREATE TABLE module_exams (
    id TEXT PRIMARY KEY,
    module_id TEXT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'NOT_STARTED',
    questions_json TEXT,
    answers_json TEXT,
    score_percent INTEGER,
    completed_at TEXT
);

CREATE TABLE flashcards (
    id TEXT PRIMARY KEY,
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    lesson_id TEXT REFERENCES lessons(id) ON DELETE SET NULL,
    front_md TEXT NOT NULL,
    back_md TEXT NOT NULL,
    source_type TEXT NOT NULL,
    due_at TEXT NOT NULL,
    stability REAL NOT NULL DEFAULT 0,
    difficulty REAL NOT NULL DEFAULT 0,
    elapsed_days INTEGER NOT NULL DEFAULT 0,
    scheduled_days INTEGER NOT NULL DEFAULT 0,
    reps INTEGER NOT NULL DEFAULT 0,
    lapses INTEGER NOT NULL DEFAULT 0,
    state INTEGER NOT NULL DEFAULT 0,
    last_review TEXT
);

CREATE TABLE review_logs (
    id TEXT PRIMARY KEY,
    card_id TEXT NOT NULL REFERENCES flashcards(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL,
    reviewed_at TEXT NOT NULL
);
