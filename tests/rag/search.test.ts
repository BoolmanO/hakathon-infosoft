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

  database.exec(readFileSync("src-tauri/migrations/0001_initial.sql", "utf8"));
  database.exec("INSERT INTO courses (id,title,created_at) VALUES ('course-1','One','now'),('course-2','Two','now'),('course-3','Three','now')");
  database.exec(readFileSync("src-tauri/migrations/0004_shared_library.sql", "utf8"));

  database.prepare(`
    INSERT INTO documents (id, course_id, filename, file_type, created_at)
    VALUES (?, ?, ?, 'pdf', 'now')
  `).run("doc-1", "kerno-library", "book.pdf");
  database.exec("INSERT INTO course_documents VALUES ('course-1', 'doc-1'), ('course-3', 'doc-1')");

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
  assert.deepEqual(await searchChunks(db, "course-3", ["степенной"]), results);
  database.exec("DELETE FROM courses WHERE id = 'course-1'");
  assert.deepEqual(await searchChunks(db, "course-3", ["степенной"]), results);
  assert.deepEqual(await searchChunks(db, "course-1", ["степенной"]), []);
});