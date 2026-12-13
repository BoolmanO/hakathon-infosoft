import assert from "node:assert/strict";
import test from "node:test";
import { mistakeCardId } from "../../src/providers/mistake-cards";
import { createMockLearningProvider, type CourseCatalog } from "../../src/providers/mock/learning";
import type { CourseLesson, Question } from "../../src/providers/types";

const question = (id: string): Question => ({
  id, kind: "choice", promptMd: `Вопрос ${id}`, explanationMd: "Решение по шагам.",
  options: [{ id: "yes", labelMd: "Верно" }, { id: "no", labelMd: "Неверно" }],
  correctOptionId: "yes",
});

const lesson: CourseLesson = {
  id: "lesson-1", title: "Тема", summary: "", objectives: [], contentMd: "Теория",
  quiz: ["q1", "q2", "q3", "q4"].map(question),
  theses: [{ id: "t1", frontMd: "Тезис", backMd: "Ответ" }],
};
const moduleId = "module-1";
const catalog: CourseCatalog = {
  course: { id: "course-1", title: "Курс", description: "" },
  modules: [{
    id: moduleId, title: "Модуль", description: "", lessons: [lesson],
    exam: { id: "exam-1", passingPercent: 70, questions: [{ ...question("e1"), lessonId: lesson.id }] },
  }],
};

const at = new Date("2026-03-08T12:00:00Z");
const assessmentId = `${lesson.id}:quiz`;

test("мини-тест: каждый неверный отправленный ответ сразу становится карточкой даже при незачёте", () => {
  const engine = createMockLearningProvider({ catalog, clock: () => at });
  const result = engine.submitQuiz(lesson.id, { q1: "no", q2: "yes", q4: "no" }, "first");
  const expected = ["q1", "q4"].map((id) => mistakeCardId("QUIZ_MISTAKE", assessmentId, id));
  assert.equal(result.passed, false);
  assert.deepEqual(result.addedCardIds, expected);
  assert.deepEqual(engine.listDueCards().map(({ id }) => id), expected);
  assert.deepEqual(engine.getSnapshot().completed, []);
  for (const card of engine.listDueCards()) {
    assert.equal(card.lessonId, lesson.id);
    assert.equal(card.moduleId, moduleId);
    assert.equal(card.sourceType, "QUIZ_MISTAKE");
    assert.match(card.backMd, /Верно\n\nРешение/);
  }
  assert.equal(engine.submitQuiz(lesson.id, { q1: "no" }, "first"), result);
  assert.equal(engine.listCards().length, 2);
});

test("ошибка в зачтённом мини-тесте даёт карточку наряду с отдельным тезисом", () => {
  const engine = createMockLearningProvider({ catalog, clock: () => at });
  const result = engine.submitQuiz(lesson.id, { q1: "no", q2: "yes", q3: "yes", q4: "yes" }, "passed");
  assert.equal(result.passed, true);
  assert.deepEqual(engine.getSnapshot().completed, [lesson.id]);
  assert.deepEqual(engine.listCards().map(({ sourceType }) => sourceType), ["QUIZ_MISTAKE", "LESSON_THESIS"]);

  const exam = engine.submitExam(moduleId, { e1: "no" }, "exam");
  assert.equal(exam.addedCardIds[0], mistakeCardId("EXAM_MISTAKE", "exam-1", "e1"));
});

test("повторная ошибка возвращает карточку в очередь без дубля и без потери истории", () => {
  let now = at;
  const engine = createMockLearningProvider({ catalog, clock: () => now });
  engine.submitQuiz(lesson.id, { q1: "no" }, "first");
  const [card] = engine.listDueCards();
  engine.reviewCard(card.id, 4);
  const [rated] = engine.listCards();
  const logs = engine.listReviewLogs(card.id);
  assert.equal(engine.listDueCards().length, 0);
  now = new Date(at.getTime() + 60_000);

  const again = engine.submitQuiz(lesson.id, { q1: "no" }, "second");
  assert.deepEqual(again.addedCardIds, []);
  assert.equal(engine.listCards().length, 1);
  assert.deepEqual(engine.listDueCards()[0].schedule, { ...rated.schedule, dueAt: now.toISOString() });
  assert.deepEqual(engine.listReviewLogs(card.id), logs);
});
