import assert from "node:assert/strict";
import { test } from "node:test";
import {
  expandQuery,
  parseExpansionResponse,
} from "../../src/services/rag/queryExpansion";

const terms = [
  "производная",
  "derivative",
  "правило степени",
  "power rule",
  "скорость изменения",
];

const lesson = {
  title: "Производная функции",
  objectives: ["Понять правило степени"],
};

test("Корректный ответ превращается в массив терминов", () => {
  const raw = JSON.stringify(terms);

  assert.deepEqual(parseExpansionResponse(raw), terms);
});

test("Повторяющиеся термины отклоняются", () => {
  const raw = JSON.stringify([
    "производная",
    "Derivative",
    "правило степени",
    "power rule",
    " derivative ",
  ]);

  assert.throws(() => parseExpansionResponse(raw));
});

test("Невалидный ответ исправляется одной повторной попыткой", async () => {
  let calls = 0;

  const chat = async () => {
    calls++;

    return calls === 1 ? "сломанный JSON" : JSON.stringify(terms);
  };

  const result = await expandQuery(chat, lesson);

  assert.deepEqual(result, terms);
  assert.equal(calls, 2);
});

test("После двух невалидных ответов третьего запроса нет", async () => {
  let calls = 0;

  const chat = async () => {
    calls++;
    return "сломанный JSON";
  };

  await assert.rejects(expandQuery(chat, lesson));
  assert.equal(calls, 2);
});