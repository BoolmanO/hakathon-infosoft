import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { test } from "node:test";
import { createLessonSourceProvider } from "../../src/services/rag/lessonSources";
import type { RagSearchDatabase } from "../../src/services/rag/search";

test("Генератор урока получает текст и страницу только выбранного курса", async (t) => {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  // Проверяем настоящую миграцию приложения, включая FTS-триггеры.
  sqlite.exec(readFileSync("src-tauri/migrations/0001_initial.sql", "utf8"));
  sqlite.exec(readFileSync("src-tauri/migrations/0004_shared_library.sql", "utf8"));
  sqlite.exec(`INSERT INTO courses (id, title, created_at) VALUES ('one', 'One', 'now'), ('two', 'Two', 'now'), ('empty', 'Empty', 'now');
    INSERT INTO documents (id, course_id, filename, file_type, total_chunks, created_at)
      VALUES ('pdf', 'one', 'book.pdf', 'pdf', 1, 'now'), ('txt', 'one', 'notes.txt', 'txt', 1, 'now'), ('other', 'two', 'secret.pdf', 'pdf', 1, 'now');
    INSERT INTO document_chunks (document_id, course_id, page_number, content)
      VALUES ('pdf', 'one', 2, 'Производная функции'), ('txt', 'one', NULL, 'Производная степени'), ('other', 'two', 1, 'Производная другого курса');`);
  const db: RagSearchDatabase = {
    async select<T>(query: string, values: unknown[]) {
      return sqlite.prepare(query).all(...values as SQLInputValue[]) as T;
    },
  };
  let calls = 0;
  const getSources = createLessonSourceProvider(db, async (messages) => {
    calls++;
    const request = JSON.parse(messages[1].content);
    assert.equal(request.title, "Производная");
    assert.deepEqual(request.objectives, ["Анализ", "Правило степени"]);
    return JSON.stringify(["производная", "derivative", "степени", "функции", "calculus"]);
  });
  const topic = { id: "lesson", title: "Производная", summary: "Правило степени" };
  const sources = await getSources({ courseId: "one", moduleTitle: "Анализ", topic });
  assert.equal(sources.length, 2);
  assert.equal(sources.find(({ filename }) => filename === "book.pdf")?.page, 2);
  assert.equal("page" in sources.find(({ filename }) => filename === "notes.txt")!, false);
  assert.ok(sources.every(({ id, text }) => typeof id === "string" && text.includes("Производная")));
  assert.deepEqual(await getSources({ courseId: "empty", moduleTitle: "Анализ", topic }), []);
  assert.equal(calls, 1);

  const unavailable = createLessonSourceProvider(db, async () => { throw new Error("fast model unavailable"); });
  const fallback = await unavailable({ courseId: "one", moduleTitle: "Анализ", topic });
  assert.equal(fallback.find(({ filename }) => filename === "book.pdf")?.page, 2);
  assert.deepEqual(fallback.map(({ filename }) => filename).sort(), ["book.pdf", "notes.txt"]);
});
