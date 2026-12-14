import assert from "node:assert/strict";
import { test } from "node:test";

import { demoCourseId } from "../../src/providers/demo-course";
import { newSchedule } from "../../src/providers/mock/scheduler";
import { collectTodayQueue, parseTodayLesson } from "../../src/providers/today";
import type { Flashcard } from "../../src/providers/types";

const now = new Date("2026-04-04T12:00:00Z");
function card(id: string, courseId: string, dueAt: string): Flashcard {
  return {
    id, courseId, lessonId: null, moduleId: null, sourceType: "MANUAL", frontMd: "Вопрос", backMd: "Ответ", createdAt: now.toISOString(),
    schedule: { ...newSchedule(now), dueAt },
  };
}

test("На сегодня объединяет курсы по сроку и не включает демо, будущие и недоступные карточки", () => {
  const cards = [
    card("b", "course-a", "2026-04-04T12:00:00Z"),
    card("not-yet", "course-b", "2026-04-04T12:00:01Z"),
    card("demo", demoCourseId, "2026-04-01T10:00:00Z"),
    card("a", "course-b", "2026-04-04T12:00:00Z"),
    card("oldest", "course-a", "2026-04-04T11:00:00Z"),
    card("invalid", "course-a", "missing"),
    card("removed-course", "course-c", "2026-04-02T10:00:00Z"),
  ];
  const startingOrder = cards.map(({ id }) => id);
  const due = collectTodayQueue(cards, new Set(["course-a", "course-b"]), now);
  assert.deepEqual(due.map(({ id }) => id), ["oldest", "a", "b"]);
  assert.deepEqual(cards.map(({ id }) => id), startingOrder);
});

test("Продолжение чтения игнорирует демо и сломанную запись", () => {
  const expected = { courseId: "course-a", lessonId: "course-a:lesson:1:1" };
  assert.deepEqual(parseTodayLesson(JSON.stringify(expected)), expected);
  for (const raw of [null, "{broken", "[]", '{"courseId":"course-a"}', JSON.stringify({ ...expected, courseId: demoCourseId })]) {
    assert.equal(parseTodayLesson(raw), null);
  }
});
