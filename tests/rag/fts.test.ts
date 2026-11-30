import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

test("Индекс FTS5 синхронизируется с изменениями фрагментов", (t) => {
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
  
  
  const find = (term: string) => database.prepare(`
  SELECT content
  FROM chunks_fts
  WHERE chunks_fts MATCH ? AND course_id = ?
`).all(term, "course-1");

database.prepare(`
  UPDATE document_chunks
  SET content = ?
  WHERE id = ?
`).run("Интеграл функции", 1);

assert.equal(find("степенной").length, 0);
assert.equal(find("интеграл").length, 1);

database.exec("BEGIN");

database.prepare(`
  INSERT INTO document_chunks
    (document_id, course_id, page_number, content)
  VALUES (?, ?, ?, ?)
`).run("doc-1", "course-1", 3, "Предел функции");

assert.equal(find("предел").length, 1);

database.exec("ROLLBACK");

assert.equal(find("предел").length, 0);
assert.equal(find("интеграл").length, 1);

database.prepare(`
  DELETE FROM document_chunks WHERE id = ?
`).run(1);

assert.equal(find("интеграл").length, 0);
});