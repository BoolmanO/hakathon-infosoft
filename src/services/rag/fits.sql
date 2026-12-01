CREATE VIRTUAL TABLE chunks_fts USING fts5(
    content,
    course_id UNINDEXED,
    document_id UNINDEXED,
    page_number UNINDEXED,
    content='document_chunks',
    content_rowid='id',
    tokenize='unicode61'
);
CREATE TRIGGER document_chunks_ai
AFTER INSERT ON document_chunks
BEGIN
    INSERT INTO chunks_fts
        (rowid, content, course_id, document_id, page_number)
    VALUES
        (new.id, new.content, new.course_id,
         new.document_id, new.page_number);
END;
CREATE TRIGGER document_chunks_ad
AFTER DELETE ON document_chunks
BEGIN
    INSERT INTO chunks_fts
        (chunks_fts, rowid, content, course_id,
         document_id, page_number)
    VALUES
        ('delete', old.id, old.content, old.course_id,
         old.document_id, old.page_number);
END;
CREATE TRIGGER document_chunks_au
AFTER UPDATE ON document_chunks
BEGIN
    INSERT INTO chunks_fts
        (chunks_fts, rowid, content, course_id,
         document_id, page_number)
    VALUES
        ('delete', old.id, old.content, old.course_id,
         old.document_id, old.page_number);

    INSERT INTO chunks_fts
        (rowid, content, course_id, document_id, page_number)
    VALUES
        (new.id, new.content, new.course_id,
         new.document_id, new.page_number);
END;


INSERT INTO chunks_fts(chunks_fts) VALUES ('rebuild');