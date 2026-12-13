import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { test } from "node:test";
import { readCitationExcerpt } from "../../src/services/rag/citationExcerpt";
import type { RagSearchDatabase } from "../../src/services/rag/search";

test("цитата открывает только исходный фрагмент текущего курса", async (t) => {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  sqlite.exec(readFileSync("src-tauri/migrations/0001_initial.sql", "utf8"));
  sqlite.exec(readFileSync("src-tauri/migrations/0004_shared_library.sql", "utf8"));
  sqlite.exec(`INSERT INTO courses (id, title, created_at) VALUES ('one', 'One', 'now'), ('two', 'Two', 'now');
    INSERT INTO documents (id, course_id, filename, file_type, total_chunks, created_at)
      VALUES ('p', 'one', 'book.pdf', 'pdf', 1, 'now'), ('t', 'one', 'notes.txt', 'txt', 1, 'now'), ('other', 'two', 'book.pdf', 'pdf', 1, 'now');
    INSERT INTO document_chunks (document_id, course_id, page_number, content)
      VALUES ('p', 'one', 2, 'Страница учебника'), ('t', 'one', NULL, 'Заметки'), ('other', 'two', 2, 'Текст другого курса');`);
  let reads = 0;
  const db: RagSearchDatabase = {
    async select<T>(query: string, values: unknown[]) {
      reads++;
      return sqlite.prepare(query).all(...values as SQLInputValue[]) as T;
    },
  };
  const pdf = { id: "1", filename: "book.pdf", page: 2 };
  assert.equal(await readCitationExcerpt(db, "one", pdf), "Страница учебника");
  assert.equal(await readCitationExcerpt(db, "one", { id: "2", filename: "notes.txt" }), "Заметки");
  assert.equal(await readCitationExcerpt(db, "two", pdf), null);
  assert.equal(await readCitationExcerpt(db, "one", { ...pdf, id: "3" }), null);
  assert.equal(await readCitationExcerpt(db, "one", { ...pdf, filename: "renamed.pdf" }), null);
  assert.equal(await readCitationExcerpt(db, "one", { ...pdf, page: 3 }), null);
  assert.equal(await readCitationExcerpt(db, "one", { ...pdf, page: undefined }), null);
  assert.equal(await readCitationExcerpt(db, "one", { ...pdf, id: "01" }), null);
  assert.equal(reads, 7);
  sqlite.exec("DELETE FROM course_documents WHERE course_id='one' AND document_id='p'");
  assert.equal(await readCitationExcerpt(db, "one", pdf), null);
});
