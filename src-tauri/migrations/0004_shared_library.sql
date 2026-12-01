CREATE TABLE course_documents (
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    PRIMARY KEY (course_id, document_id)
);

CREATE INDEX course_documents_document_id ON course_documents(document_id);
CREATE INDEX document_chunks_document_id ON document_chunks(document_id);

-- Внутренняя запись сохраняет существующие внешние ключи документов и FTS.
-- Пользовательские курсы ссылаются на книги только через course_documents.
INSERT INTO courses (id, title, created_at)
VALUES ('kerno-library', 'Общая библиотека', CURRENT_TIMESTAMP);

INSERT INTO course_documents (course_id, document_id)
SELECT course_id, id FROM documents;

UPDATE documents SET course_id = 'kerno-library';

CREATE TRIGGER documents_link_to_course AFTER INSERT ON documents
WHEN new.course_id <> 'kerno-library' BEGIN
    INSERT INTO course_documents (course_id, document_id) VALUES (new.course_id, new.id);
END;
