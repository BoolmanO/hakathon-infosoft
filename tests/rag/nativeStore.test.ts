import assert from "node:assert/strict";
import { test } from "node:test";
import { importDocument, type AtomicDocumentStore, type PreparedDocument } from "../../src/services/rag/importDocuments";
import type { ImportProgress } from "../../src/services/rag/progress";

test("Готовый документ передаётся атомарному хранилищу, done только после записи", async () => {
  const progress: ImportProgress[] = [];
  let received: PreparedDocument | undefined;
  let finish!: () => void;
  const saved = new Promise<void>((resolve) => { finish = resolve; });
  const store: AtomicDocumentStore = {
    async replaceDocument(document, notify) {
      received = document;
      notify({ stage: "saving", completed: 0, total: document.chunks.length });
      await saved;
    },
  };
  const pending = importDocument(store, "course", "notes.MD", new TextEncoder().encode("Производная функции"), (p) => progress.push(p));
  // Парсинг возвращает Promise, хранилище вызывается на следующем микрошаге.
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.ok(received);
  assert.equal(received.courseId, "course");
  assert.equal(received.fileType, "md");
  assert.deepEqual(received.chunks, [{ content: "Производная функции", page_number: null }]);
  assert.equal(progress.some(({ stage }) => stage === "done"), false);
  finish();
  const result = await pending;
  assert.equal(result.documentId, received.documentId);
  assert.equal(result.totalChunks, 1);
  assert.equal(progress.at(-1)?.stage, "done");
});

test("Ошибка нативного сохранения не сообщает об успешном импорте", async () => {
  const stages: string[] = [];
  await assert.rejects(importDocument({
    async replaceDocument() { throw new Error("write failed"); },
  }, "course", "notes.txt", new TextEncoder().encode("Текст"), ({ stage }) => stages.push(stage)), /write failed/);
  assert.equal(stages.includes("done"), false);
});
