import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeLlmBaseUrl } from "../../src/lib/llm-settings";
import { readJson } from "../../src/lib/llm";
import { newSchedule, nextSchedule, previewSchedule } from "../../src/providers/mock/scheduler";

test("базовый URL принимает локальный API и удаляет завершающие слеши", () => {
  assert.equal(normalizeLlmBaseUrl(" http://127.0.0.1:8080/v1/// "), "http://127.0.0.1:8080/v1");
  assert.throws(() => normalizeLlmBaseUrl("https://example.test/v1?key=value"));
});

test("JSON-объект читается из ответа провайдера с пояснением и Markdown", () => {
  assert.deepEqual(readJson('Результат: ```json\n{"ready":true}\n```'), { ready: true });
  assert.deepEqual(readJson('План: {"modules":[]} Готово.'), { modules: [] });
  const lesson = { contentMd: "JSON: ```json null```" };
  assert.deepEqual(readJson(JSON.stringify(lesson)), lesson);
  assert.deepEqual(readJson(["```json", JSON.stringify(lesson), "```"].join("\n")), lesson);
  assert.throws(() => readJson('{"modules":'));
});

test("FSRS согласует прогноз со следующей датой и считает время от предыдущей оценки", () => {
  const startedAt = new Date("2026-01-01T10:00:00Z");
  const initial = newSchedule(startedAt);
  const first = nextSchedule(initial, 4, startedAt);
  assert.equal(first.elapsedDays, 0);
  assert.equal(first.dueAt, previewSchedule(initial, startedAt).find(({ rating }) => rating === 4)?.dueAt);

  const repeatedAt = new Date("2026-01-20T10:00:00Z");
  const second = nextSchedule(first, 3, repeatedAt);
  assert.equal(second.elapsedDays, 19);
  assert.ok(Date.parse(second.dueAt) > repeatedAt.getTime());
});

test("FSRS согласует прогноз с первым интервалом «Легко» и сохраняет лестницу", () => {
  const startedAt = new Date("2026-01-01T10:00:00Z");
  const initial = newSchedule(startedAt);
  const first = nextSchedule(initial, 4, startedAt);
  assert.equal(first.dueAt, "2026-01-03T10:00:00.000Z");
  assert.equal(first.dueAt, previewSchedule(initial, startedAt).find(({ rating }) => rating === 4)?.dueAt);
  assert.equal(first.easyStreak, 1);

  const second = nextSchedule(first, 4, new Date(first.dueAt));
  const third = nextSchedule(second, 4, new Date(second.dueAt));
  assert.equal(third.easyStreak, 0);
  assert.equal(third.level, 1);
});
