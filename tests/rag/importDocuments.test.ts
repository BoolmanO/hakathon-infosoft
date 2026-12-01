import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { SQLInputValue } from "node:sqlite";
import { test } from "node:test";

import { importDocument } from "../../src/services/rag/importDocuments";
import { searchChunks } from "../../src/services/rag/search";
import type { RagSearchDatabase } from "../../src/services/rag/search";
import type { TransactionalRagDatabase } from "../../src/services/rag/storage";
import { retrieveContext } from "../../src/services/rag/retrieveContext";
import { formatContext } from "../../src/services/rag/formatContext";

test("Импорт PDF позволяет найти источник на странице 2", async (t) => {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());

  sqlite.exec("PRAGMA foreign_keys = ON");
  sqlite.exec(readFileSync("src-tauri/migrations/0001_initial.sql", "utf8"));
  sqlite.exec(readFileSync("src-tauri/migrations/0004_shared_library.sql", "utf8"));

  sqlite.prepare(`
    INSERT INTO courses (id, title, created_at)
    VALUES (?, ?, ?)
  `).run("course-1", "Математика", new Date().toISOString());

  const db: TransactionalRagDatabase & RagSearchDatabase = {
    async execute(query, values) {
      return sqlite.prepare(query).run(...(values as SQLInputValue[]));
    },

    async select<T>(query: string, values: unknown[]): Promise<T> {
      return sqlite.prepare(query).all(...(values as SQLInputValue[])) as T;
    },

    async transaction(work) {
      sqlite.exec("BEGIN");

      try {
        await work(db);
        sqlite.exec("COMMIT");
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };

  const bytes = new Uint8Array(
    readFileSync("fixtures/proizvodnye.pdf")
  );

  const imported = await importDocument(
    db,
    "course-1",
    "proizvodnye.pdf",
    bytes
  );

  assert.ok(imported.totalChunks > 0);

  const document = sqlite.prepare(`
    SELECT total_chunks FROM documents WHERE id = ?
  `).get(imported.documentId);

  assert.ok(document);
  assert.equal(document.total_chunks, imported.totalChunks);

  const results = await searchChunks(db, "course-1", ["степенной"]);

  assert.ok(results.some((chunk) => chunk.page_number === 2));
  assert.ok(results.every((chunk) => chunk.filename === "proizvodnye.pdf"));

  const otherCourse = await searchChunks(db, "course-2", ["степенной"]);

  assert.deepEqual(otherCourse, []);

  const replacement = await importDocument(
  db,
  "course-1",
  "proizvodnye.pdf",
  bytes
);

assert.notEqual(replacement.documentId, imported.documentId);

const documentsBefore = sqlite
  .prepare("SELECT * FROM documents ORDER BY id")
  .all();

const chunksBefore = sqlite
  .prepare("SELECT * FROM document_chunks ORDER BY id")
  .all();

assert.equal(documentsBefore.length, 1);
assert.equal(documentsBefore[0].id, replacement.documentId);
assert.equal(chunksBefore.length, replacement.totalChunks);

const searchBefore = await searchChunks(db, "course-1", ["степенной"]);

sqlite.exec(`
  CREATE TRIGGER test_reject_second_page
  BEFORE INSERT ON document_chunks
  WHEN new.page_number = 2
  BEGIN
    SELECT RAISE(ABORT, 'test write failure');
  END;
`);

await assert.rejects(
  importDocument(db, "course-1", "proizvodnye.pdf", bytes),
  /test write failure/
);

assert.deepEqual(
  sqlite.prepare("SELECT * FROM documents ORDER BY id").all(),
  documentsBefore
);

assert.deepEqual(
  sqlite.prepare("SELECT * FROM document_chunks ORDER BY id").all(),
  chunksBefore
);

assert.deepEqual(
  await searchChunks(db, "course-1", ["степенной"]),
  searchBefore
);

let modelCalls = 0;

const chat = async () => {
  modelCalls++;

  return JSON.stringify([
    "степенной",
    "производная",
    "derivative",
    "power rule",
    "дифференцирование",
  ]);
};

const lesson = {
  title: "Правило степени",
  objectives: ["Найти производную степенной функции"],
};

const context = await retrieveContext(
  db,
  chat,
  "course-1",
  lesson
);

assert.equal(modelCalls, 1);
assert.ok(context.length > 0 && context.length <= 6);

const formatted = formatContext(context);

assert.ok(
  formatted.includes("[source: proizvodnye.pdf, page: 2]")
);

const emptyContext = await retrieveContext(
  db,
  chat,
  "course-2",
  lesson
);

assert.deepEqual(emptyContext, []);
assert.equal(modelCalls, 1);
});
