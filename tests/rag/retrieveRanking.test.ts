import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { test, type TestContext } from "node:test";

import { importDocument } from "../../src/services/rag/importDocuments";
import { retrieveContext } from "../../src/services/rag/retrieveContext";
import { searchChunks, type RagSearchDatabase } from "../../src/services/rag/search";
import type { TransactionalRagDatabase } from "../../src/services/rag/storage";
import type { LessonSearchInput } from "../../src/services/rag/queryExpansion";

const course = "course-ranking";

function setup(t: TestContext) {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  sqlite.exec("PRAGMA foreign_keys = ON");
  sqlite.exec(readFileSync("src-tauri/migrations/0001_initial.sql", "utf8"));
  sqlite.exec(readFileSync("src-tauri/migrations/0004_shared_library.sql", "utf8"));
  sqlite.prepare("INSERT INTO courses (id,title,created_at) VALUES (?,?,?),('other','Other','now')")
    .run(course, "Математика", "now");
  const db: TransactionalRagDatabase & RagSearchDatabase = {
    async select<T>(query: string, values: unknown[]) {
      return sqlite.prepare(query).all(...values as SQLInputValue[]) as T;
    },
    async execute(query, values) {
      return sqlite.prepare(query).run(...values as SQLInputValue[]);
    },
    async transaction(work) {
      sqlite.exec("BEGIN");
      try { const result = await work(db); sqlite.exec("COMMIT"); return result; }
      catch (error) { sqlite.exec("ROLLBACK"); throw error; }
    },
  };
  function add(owner: string, id: string, filename: string, pages: string[]) {
    sqlite.prepare("INSERT INTO documents (id,course_id,filename,file_type,total_chunks,created_at) VALUES (?,?,?,'pdf',?,'now')")
      .run(id, owner, filename, pages.length);
    const insert = sqlite.prepare("INSERT INTO document_chunks (document_id,course_id,page_number,content) VALUES (?,?,?,?)");
    pages.forEach((text, index) => insert.run(id, owner, index + 1, text));
  }

  return { db, add };
}

const probes: Array<[string, string, number, string[]]> = [
  ["Линейная функция и наклон", "Связать коэффициент с наклоном прямой", 1, ["коэффициент", "регрессия", "наклон", "МНК", "корреляция"]],
  ["Наклон прямой", "Найти наклон по уравнению прямой", 1, ["угловой коэффициент", "прямая", "коэффициент", "аппроксимация", "погрешность"]],
  ["Наклон касательной", "Определить связь с производной в точке", 1, ["касательная", "угол", "синус", "косинус", "тригонометрия"]],
  ["График функции", "Читать график линейной функции", 1, ["визуализация", "экспонента", "масштаб", "график", "ось"]],
  ["Коэффициент задаёт наклон", "Разобрать пример линейной функции f(x)=3x+2", 1, ["коэффициент", "регрессия", "модель", "смещение", "выборка"]],
  ["Правило степени", "Вычислять производную степенной функции", 2, ["степень", "степени", "логарифм", "экспонента", "показательная функция"]],
  ["Производная степенной функции", "Найти показатель после дифференцирования", 2, ["производная", "многочлен", "дифференциал", "уравнение", "интеграл"]],
  ["Натуральный показатель", "Применять правило степени к натуральному показателю", 2, ["показатель", "экспонента", "основание", "логарифм", "степень"]],
  ["Новый показатель на единицу меньше", "Определить новый показатель производной", 2, ["новый показатель", "производная", "показатель", "степени", "коэффициент"]],
  ["Производная x³", "Разобрать пример: производная x³ равна 3x²", 2, ["производная", "степенной", "парабола", "многочлен", "коэффициент"]],
];

async function oldSearch(db: RagSearchDatabase, input: LessonSearchInput, terms: string[]) {
  const suggested = await searchChunks(db, course, terms);
  if (suggested.length) return suggested;
  const words = [input.title, ...input.objectives].join(" ").toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  return searchChunks(db, course, [...new Set(words)].slice(0, 12));
}

test("топ-3 на десяти учебных запросах: настоящий PDF, соседние темы и фиксированные подсказки", async (t) => {
  const { db, add } = setup(t);
  await importDocument(db, course, "proizvodnye.pdf", new Uint8Array(readFileSync("fixtures/proizvodnye.pdf")));
  add(course, "regression", "regression.pdf", [
    "Регрессия: коэффициент и смещение. МНК, корреляция. Выборка и модель.",
    "Угловой коэффициент оценивается по точкам. Прямая и аппроксимация. Погрешность и смещение.",
    "Коэффициент корреляции. Регрессия. Эта модель и выборка.",
  ]);
  add(course, "functions", "functions.pdf", [
    "Экспонента и логарифм: основание, показатель, степень. График показательной функции.",
    "Свойства степени и степени отрицательных чисел. Экспонента и логарифм, основание и показатель.",
    "Визуализация показательной функции: масштаб, ось, график и экспонента.",
  ]);
  add(course, "geometry", "geometry.pdf", [
    "Тригонометрия: синус, косинус и угол. Касательная к окружности и радиус.",
    "Касательная к окружности. Угол, синус, косинус, тригонометрия.",
    "Тригонометрия: касательная и угол между радиусами. Косинус и синус.",
  ]);
  add(course, "analysis", "analysis.pdf", [
    "Дифференциал и интеграл. Уравнение порядка два и производная. Многочлен.",
    "Интеграл, дифференциал, производная и дифференциальное уравнение.",
    "Парабола и многочлен. Коэффициент, производная и экстремумы.",
  ]);
  add("other", "private", "other-course.pdf", ["Правило степени. Производная степенной функции и натуральный показатель."]);

  let oldHits = 0;
  let newHits = 0;
  for (const [title, objective, page, hints] of probes) {
    const input = { title, objectives: [objective] };
    const previous = await oldSearch(db, input, hints);
    const current = await retrieveContext(db, async () => JSON.stringify(hints), course, input);
    const found = (chunks: typeof current) => chunks.slice(0, 3).some((chunk) =>
      chunk.filename === "proizvodnye.pdf" && chunk.page_number === page
    );
    oldHits += Number(found(previous));
    newHits += Number(found(current));
    assert.ok(current.every(({ filename }) => filename !== "other-course.pdf"), "курс должен оставаться изолирован");
    assert.equal(new Set(current.map(({ id }) => id)).size, current.length, "дубликаты ID недопустимы");
    assert.ok(current.length <= 6);
    t.diagnostic(`${title}: раньше ${Number(found(previous))}, теперь ${Number(found(current))}`);
  }
  t.diagnostic(`Recall@3 (две размеченные страницы + синтетические соседние темы): ${oldHits}/10 → ${newHits}/10`);
  assert.equal(newHits, probes.length);
  assert.ok(newHits > oldHits);
});

test("точная фраза сохраняет приоритет, а подсказки добавляют страницы без буквального совпадения", async (t) => {
  const { db, add } = setup(t);
  add(course, "primary", "core.pdf", ["Правило степени: практические упражнения."]);
  add(course, "secondary", "extra.pdf", ["Дифференцирование степенной функции."]);
  add(course, "noise", "noise.pdf", ["Степени отрицательных чисел. Логарифм."]);
  const input = { title: "Правило степени", objectives: [] };
  const hints = ["дифференцирование", "степенной функции", "логарифм", "основание", "уравнение"];
  const both = await retrieveContext(db, async () => JSON.stringify(hints), course, input);
  assert.equal(both[0].filename, "core.pdf");
  assert.ok(both.some(({ filename }) => filename === "extra.pdf"));
  const local = await retrieveContext(db, async () => { throw new Error("offline"); }, course, input);
  assert.equal(local[0].filename, "core.pdf");
});
