import assert from "node:assert/strict";
import test from "node:test";
import { createDemoSnapshot, demoCatalog, demoCourseId, demoLessonId } from "../../src/providers/demo-course";
import { parseLessonDiagram } from "../../src/lib/lesson-diagram";
import { createMockLearningProvider } from "../../src/providers/mock/learning";

test("демо-урок и карточки работают без сети и не входят в список пользовательских курсов", () => {
  const now = new Date("2026-03-08T12:00:00Z");
  const engine = createMockLearningProvider({ catalog: demoCatalog, snapshot: createDemoSnapshot(now), clock: () => now });
  assert.equal(demoCourseId.startsWith("course-"), false);
  const lesson = engine.getLesson(demoLessonId);
  const diagram = lesson.contentMd.match(/```kerno-diagram\n([\s\S]+?)\n```/)?.[1];
  assert.ok(diagram && parseLessonDiagram(diagram));
  assert.equal(lesson.quiz.questions.length, 3);
  assert.equal(engine.listDueCards().length, 1);
  assert.equal(engine.listDueCards()[0].courseId, demoCourseId);

  const result = engine.submitQuiz(demoLessonId, { power: "o1", factor: "o1", slope: "o3" }, "demo-wrong");
  assert.equal(result.passed, false);
  assert.equal(result.addedCardIds.length, 1);
  const [mistake] = engine.listDueCards().filter(({ sourceType }) => sourceType === "QUIZ_MISTAKE");
  assert.equal(mistake.lessonId, demoLessonId);
  assert.match(mistake.backMd, /4x\^3/);
  engine.reviewCard(mistake.id, 4);
  assert.equal(engine.listDueCards().filter(({ sourceType }) => sourceType === "QUIZ_MISTAKE").length, 0);
  assert.equal(engine.listReviewLogs(mistake.id).length, 1);
});
