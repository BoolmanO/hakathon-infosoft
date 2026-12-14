import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { fileImportSource, importBatch, updateImportResults, type ImportFile } from "../../src/services/rag/importBatch";
import { importDocument, type AtomicDocumentStore, type PreparedDocument } from "../../src/services/rag/importDocuments";

test("повреждённый PDF посреди пачки не мешает остальным: повтор только ошибки", async () => {
  const pdf = new Uint8Array(readFileSync("fixtures/proizvodnye.pdf"));
  const file = (name: string) => fileImportSource(new File([pdf], name));
  const first = file("01-good.pdf");
  let readable = false;
  const broken = {
    name: "02-broken.pdf",
    read: async () => readable ? pdf : new TextEncoder().encode("%PDF-1.6\ninvalid"),
  };
  const last = file("03-good.pdf");
  const persisted: PreparedDocument[] = [];
  const order: string[] = [];
  const store: AtomicDocumentStore = {
    async replaceDocument(document) { persisted.push(document); },
  };
  const importOne = async (item: ImportFile) => {
    order.push(item.name);
    await importDocument(store, "course-1", item.name, await item.read());
  };
  const result = await importBatch([first, broken, last], importOne);
  assert.deepEqual(order, [first.name, broken.name, last.name]);
  assert.deepEqual(result.map(({ ok }) => ok), [true, false, true]);
  if (result[1].ok) assert.fail("битый PDF ошибочно отмечен добавленным");
  assert.match(result[1].message, /Повреждённый или нечитаемый PDF/);
  assert.deepEqual(persisted.map(({ filename }) => filename), [first.name, last.name]);
  assert.ok(persisted.every(({ chunks }) => chunks.some(({ page_number }) => page_number === 2)));

  readable = true;
  const retry = await importBatch(result.filter(({ ok }) => !ok).map(({ file }) => file), importOne);
  assert.deepEqual(order, [first.name, broken.name, last.name, broken.name]);
  assert.deepEqual(updateImportResults(result, retry).map(({ ok }) => ok), [true, true, true]);
  assert.deepEqual(persisted.map(({ filename }) => filename), [first.name, last.name, broken.name]);
});

test("ошибка чтения, отказ от OCR и ошибка записи не помечают файл как добавленный", async () => {
  const files = ["disappeared.pdf", "scan.pdf", "storage.pdf", "notes.md"].map((name) => ({
    name, async read() {
      if (name === "disappeared.pdf") throw new DOMException("Not available", "NotReadableError");
      return new Uint8Array();
    },
  }));
  const outcome = await importBatch(files, async (file) => {
    await file.read();
    if (file.name === "scan.pdf") throw new Error("Распознавание отменено. Учебник не добавлен.");
    if (file.name === "storage.pdf") throw "Не удалось записать файл.";
  });
  assert.deepEqual(outcome.map(({ ok }) => ok), [false, false, false, true]);
  assert.deepEqual(outcome.flatMap((result) => result.ok ? [] : [result.message]), [
    "Не удалось прочитать файл. Если он переехал, выбери его заново.",
    "Распознавание отменено. Учебник не добавлен.",
    "Не удалось записать файл.",
  ]);
});
