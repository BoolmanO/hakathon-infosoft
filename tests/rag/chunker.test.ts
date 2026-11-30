import assert from "node:assert/strict";
import { test } from "node:test";
import { chunkText } from "../../src/services/rag/chunker";

test("Пустой текст возвращает пустой массив", () => {
  assert.deepEqual(chunkText(""), []);
  assert.deepEqual(chunkText(" \n\t "), []);
});

test("Короткий текст возвращается целиком", () => {
  const text = "Производная функции";

  assert.deepEqual(chunkText(text), [text]);
});

test("Длинный текст сохраняется с перекрытием 200 символов", () => {
  const text = Array.from(
    { length: 600 },
    (_, index) => `Слово${index}`
  ).join(" ");

  const chunks = chunkText(text);

  assert.ok(chunks.length > 1);

  for (const chunk of chunks) {
    assert.ok(chunk.length <= 1200);
  }

  for (let i = 1; i < chunks.length; i++) {
    assert.equal(
      chunks[i - 1].slice(-200),
      chunks[i].slice(0, 200)
    );
  }

  const restored = chunks[0] + chunks
    .slice(1)
    .map((chunk) => chunk.slice(200))
    .join("");

  assert.equal(restored, text);
});

test("Текст ровно в 1200 символов остаётся одним фрагментом", () => {
  const text = "а".repeat(1200);

  assert.deepEqual(chunkText(text), [text]);
});

test("Текст без пробелов режется без лишнего последнего фрагмента", () => {
  const lengths = chunkText("а".repeat(2500))
    .map((chunk) => chunk.length);

  assert.deepEqual(lengths, [1200, 1200, 500]);

  const exactLengths = chunkText("а".repeat(2200))
    .map((chunk) => chunk.length);

  assert.deepEqual(exactLengths, [1200, 1200]);
});

test("Граница абзаца учитывается для LF и CRLF", () => {
  const paragraph = "а".repeat(800);

  for (const separator of ["\n\n", "\r\n\r\n"]) {
    const text = paragraph + separator + "б".repeat(1800);

    assert.equal(chunkText(text)[0], paragraph);
  }
});

test("Markdown-заголовки от первого до шестого уровня учитываются", () => {
  const prefix = "а".repeat(800) + "\n";

  for (let level = 1; level <= 6; level++) {
    const heading = "#".repeat(level) + " Раздел\n";
    const text = prefix + heading + "б".repeat(1800);

    assert.equal(chunkText(text)[0], prefix);
  }
});