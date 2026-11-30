import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

test("Новый фрагмент автоматически появляется в поисковом индексе", (t) => {
  const database = new DatabaseSync(":memory:");

  t.after(() => database.close());

  database.exec(`
    CREATE TABLE document_chunks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id TEXT NOT NULL,
      course_id TEXT NOT NULL,
      page_number INTEGER,
      content TEXT NOT NULL
    );
  `);

  const sql = readFileSync("src/services/rag/fits.sql", "utf8");
  database.exec(sql);

  database.prepare(`
    INSERT INTO document_chunks
      (document_id, course_id, page_number, content)
    VALUES (?, ?, ?, ?)
  `).run("doc-1", "course-1", 2, "Производная степенной функции");

  const results = database.prepare(`
    SELECT content, page_number
    FROM chunks_fts
    WHERE chunks_fts MATCH ? AND course_id = ?
  `).all("степенной", "course-1");

  assert.equal(results.length, 1);
  assert.equal(results[0].page_number, 2);
  assert.equal(results[0].content, "Производная степенной функции");
});