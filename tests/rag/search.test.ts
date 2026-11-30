import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { SQLInputValue } from "node:sqlite";
import { test } from "node:test";

import { searchChunks } from "../../src/services/rag/search";
import type { RagSearchDatabase } from "../../src/services/rag/search";

test("Поиск возвращает источник только из выбранного курса", async (t) => {
  const database = new DatabaseSync(":memory:");
  t.after(() => database.close());

  database.exec(`
    CREATE TABLE documents (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL,
      filename TEXT NOT NULL
    );

    CREATE TABLE document_chunks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id TEXT NOT NULL,
      course_id TEXT NOT NULL,
      page_number INTEGER,
      content TEXT NOT NULL
    );
  `);

  database.exec(readFileSync("src/services/rag/fits.sql", "utf8"));

  database.prepare(`
    INSERT INTO documents (id, course_id, filename)
    VALUES (?, ?, ?)
  `).run("doc-1", "course-1", "book.pdf");

  database.prepare(`
    INSERT INTO document_chunks
      (document_id, course_id, page_number, content)
    VALUES (?, ?, ?, ?)
  `).run("doc-1", "course-1", 2, "Производная степенной функции");

  const db: RagSearchDatabase = {
    async select<T>(query: string, values: unknown[]): Promise<T> {
      const rows = database
        .prepare(query)
        .all(...(values as SQLInputValue[]));

      return rows as T;
    },
  };

  const results = await searchChunks(db, "course-1", ["степенной"]);

  assert.equal(results.length, 1);
  assert.equal(results[0].filename, "book.pdf");
  assert.equal(results[0].page_number, 2);
  assert.equal(results[0].content, "Производная степенной функции");

  const otherCourse = await searchChunks(db, "course-2", ["степенной"]);

  assert.deepEqual(otherCourse, []);
});