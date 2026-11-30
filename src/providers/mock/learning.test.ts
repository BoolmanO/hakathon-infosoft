import { beforeEach, describe, expect, it } from "vitest";
import { createMockLearningProvider, type LearningSnapshot } from "./learning";
import { MOCK_LEARNING_STORAGE_KEY } from "./learning";
import { programmingModules } from "./programming";

/** Правильные ответы живут только в исходных данных: QuestionView их не отдаёт. */
function correctAnswersFor(lessonId: string) {
  const lesson = programmingModules
    .flatMap((module) => module.lessons)
    .find(({ id }) => id === lessonId)!;
  return Object.fromEntries(lesson.quiz.map((question) => [
    question.id,
    question.kind === "choice" ? question.correctOptionId : question.acceptedAnswers[0],
  ]));
}

/** Детерминированные часы: тест сам двигает время. */
function fixedClock(start: Date) {
  let current = start;
  const clock = () => current;
  clock.set = (next: Date) => { current = next; };
  clock.advanceDays = (days: number) => { current = new Date(current.getTime() + days * 86_400_000); };
  return clock as (() => Date) & { set: (d: Date) => void; advanceDays: (n: number) => void };
}

/** Хранилище в памяти: проверяем и персистентность, без браузера. */
function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
    raw: map,
  };
}

const START = new Date("2026-01-01T09:00:00.000Z");

describe("очередь повторения", () => {
  it("свежие карточки попадают в очередь сразу", () => {
    const learning = createMockLearningProvider({ clock: fixedClock(START) });

    const due = learning.listDueCards(START);

    expect(due.length).toBeGreaterThan(0);
    expect(due.every(({ schedule }) => Date.parse(schedule.dueAt) <= START.getTime())).toBe(true);
  });

  it("очередь отсортирована по сроку — самые просроченные первыми", () => {
    const learning = createMockLearningProvider({ clock: fixedClock(START) });

    const due = learning.listDueCards(START);
    const times = due.map(({ schedule }) => Date.parse(schedule.dueAt));

    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it("карточка с будущим сроком не попадает в очередь на сегодня", () => {
    const clock = fixedClock(START);
    const learning = createMockLearningProvider({ clock });

    const [first] = learning.listDueCards(START);
    // «Легко» откладывает карточку на несколько дней вперёд.
    const updated = learning.reviewCard(first.id, 4);
    const later = new Date(Date.parse(updated.schedule.dueAt) - 60_000);

    expect(learning.listDueCards(later).some(({ id }) => id === first.id)).toBe(false);
  });

  it("после наступления срока карточка снова доступна", () => {
    const clock = fixedClock(START);
    const learning = createMockLearningProvider({ clock });

    const [first] = learning.listDueCards(START);
    const updated = learning.reviewCard(first.id, 4);
    const whenDue = new Date(updated.schedule.dueAt);

    expect(learning.listDueCards(whenDue).some(({ id }) => id === first.id)).toBe(true);
  });
});

describe("оценка карточки", () => {
  it("пересчитывает расписание и пишет запись в журнал повторений", () => {
    const learning = createMockLearningProvider({ clock: fixedClock(START) });
    const [card] = learning.listDueCards(START);
    const before = learning.listReviewLogs(card.id).length;

    const updated = learning.reviewCard(card.id, 3);
    const logs = learning.listReviewLogs(card.id);

    expect(logs.length).toBe(before + 1);
    expect(logs.at(-1)).toMatchObject({ cardId: card.id, rating: 3 });
    expect(logs.at(-1)!.nextDueAt).toBe(updated.schedule.dueAt);
    expect(updated.schedule.reps).toBe(card.schedule.reps + 1);
    expect(updated.schedule.lastReviewAt).toBe(START.toISOString());
  });

  it("«Снова» увеличивает счётчик провалов только у карточки из Review", () => {
    const clock = fixedClock(START);
    const learning = createMockLearningProvider({ clock });

    const [first, second] = learning.listDueCards(START);

    // У новой карточки провал — это шаг обучения, а не lapse.
    const fresh = learning.reviewCard(first.id, 1);
    expect(fresh.schedule.lapses).toBe(0);

    // Доводим вторую карточку до состояния Review — только там провал считается lapse.
    const graduated = learning.reviewCard(second.id, 3);
    expect(graduated.schedule.state).toBe(2);

    // Карточку можно оценить только по наступлении срока.
    clock.advanceDays(30);

    const relapsed = learning.reviewCard(second.id, 1);
    expect(relapsed.schedule.lapses).toBe(graduated.schedule.lapses + 1);
  });

  it("отказывает, если срок повторения ещё не наступил", () => {
    const learning = createMockLearningProvider({ clock: fixedClock(START) });
    const [card] = learning.listDueCards(START);
    const updated = learning.reviewCard(card.id, 4);

    const tooEarly = new Date(Date.parse(updated.schedule.dueAt) - 60_000);

    expect(() => learning.reviewCard(card.id, 3, tooEarly)).toThrow(/Срок повторения/);
  });

  it("отказывает на неизвестной оценке", () => {
    const learning = createMockLearningProvider({ clock: fixedClock(START) });
    const [card] = learning.listDueCards(START);

    expect(() => learning.reviewCard(card.id, 5 as never)).toThrow(/Неизвестная оценка/);
  });

  it("предпросмотр не меняет сохранённое расписание", () => {
    const learning = createMockLearningProvider({ clock: fixedClock(START) });
    const [card] = learning.listDueCards(START);
    const before = learning.listDueCards(START).find(({ id }) => id === card.id)!;

    learning.previewReview(card.id, START);

    const after = learning.listDueCards(START).find(({ id }) => id === card.id)!;
    expect(after.schedule).toEqual(before.schedule);
  });

  it("предпросмотр совпадает с тем, что затем применит оценка", () => {
    const learning = createMockLearningProvider({ clock: fixedClock(START) });
    const [card] = learning.listDueCards(START);

    const preview = learning.previewReview(card.id, START);
    const previewed = preview.find(({ rating }) => rating === 3)!;
    const applied = learning.reviewCard(card.id, 3);

    expect(applied.schedule.dueAt).toBe(previewed.dueAt);
  });
});

describe("создание карточек", () => {
  it("ручная карточка получает тип MANUAL и не привязана к модулю", () => {
    const learning = createMockLearningProvider({ clock: fixedClock(START) });

    const card = learning.addCard({ frontMd: "Что такое срез?", backMd: "Часть последовательности." });

    expect(card.sourceType).toBe("MANUAL");
    expect(card.lessonId).toBeNull();
    expect(card.moduleId).toBeNull();
  });

  it("карточка урока получает модуль из урока", () => {
    const learning = createMockLearningProvider({ clock: fixedClock(START) });
    const module = learning.getRoadmap()[0];
    const lesson = module.lessons[0];

    const card = learning.addCard({
      frontMd: "Что делает elif?",
      backMd: "Проверяет дополнительное условие.",
      lessonId: lesson.id,
    });

    expect(card.lessonId).toBe(lesson.id);
    expect(card.moduleId).toBe(module.id);
  });

  it("пустые поля не сохраняются", () => {
    const learning = createMockLearningProvider({ clock: fixedClock(START) });

    expect(() => learning.addCard({ frontMd: "   ", backMd: "ответ" })).toThrow(/Заполни/);
  });

  it("повторная карточка с тем же текстом не дублируется", () => {
    const learning = createMockLearningProvider({ clock: fixedClock(START) });
    const draft = { frontMd: "Что такое кортеж?", backMd: "Неизменяемая последовательность." };

    const first = learning.addCard(draft);
    const second = learning.addCard(draft);

    expect(second.id).toBe(first.id);
  });
});

describe("автосоздание карточек из ошибок и тезисов", () => {
  it("неверный ответ мини-теста создаёт карточку ошибки для этого урока", () => {
    const learning = createMockLearningProvider({ clock: fixedClock(START) });
    const module = learning.getRoadmap()[0];
    const lessonId = module.lessons[0].id;
    const quiz = learning.getLesson(lessonId)!.quiz;
    const before = learning.listCards().length;

    const answers = Object.fromEntries(quiz.questions.map(({ id }) => [id, "__заведомо неверно__"]));
    const result = learning.submitQuiz(lessonId, answers, "attempt-mistakes");

    const mistakes = learning.listCards().filter(({ sourceType }) => sourceType === "QUIZ_MISTAKE");
    expect(result.passed).toBe(false);
    expect(mistakes.length).toBeGreaterThan(0);
    expect(mistakes.every(({ lessonId: id }) => id === lessonId)).toBe(true);
    expect(learning.listCards().length).toBeGreaterThan(before);
  });

  it("успешный мини-тест создаёт карточки тезисов", () => {
    const learning = createMockLearningProvider({ clock: fixedClock(START) });
    const module = learning.getRoadmap()[0];
    const lessonId = module.lessons[0].id;
    const answers = correctAnswersFor(lessonId);

    learning.submitQuiz(lessonId, answers, "attempt-theses");

    const theses = learning.listCards().filter(({ sourceType, lessonId: id }) =>
      sourceType === "LESSON_THESIS" && id === lessonId);
    expect(theses.length).toBeGreaterThan(0);
  });

  it("повторная попытка не размножает одинаковые карточки", () => {
    const learning = createMockLearningProvider({ clock: fixedClock(START) });
    const module = learning.getRoadmap()[0];
    const lessonId = module.lessons[0].id;
    const quiz = learning.getLesson(lessonId)!.quiz;
    const answers = Object.fromEntries(quiz.questions.map(({ id }) => [id, "__неверно__"]));

    learning.submitQuiz(lessonId, answers, "attempt-1");
    const afterFirst = learning.listCards().length;
    learning.submitQuiz(lessonId, answers, "attempt-2");

    expect(learning.listCards().length).toBe(afterFirst);
  });
});

describe("сохранение состояния", () => {
  it("пишет снапшот в хранилище и восстанавливает его при следующем запуске", () => {
    const storage = memoryStorage();
    const clock = fixedClock(START);
    const learning = createMockLearningProvider({ storage, clock });

    const [card] = learning.listDueCards(START);
    learning.reviewCard(card.id, 3);
    expect(storage.raw.get(MOCK_LEARNING_STORAGE_KEY)).toBeTruthy();

    const restored = createMockLearningProvider({ storage, clock });
    const logs = restored.listReviewLogs(card.id);

    expect(logs.length).toBe(1);
    expect(logs[0].rating).toBe(3);
  });

  it("битый снапшот не валит приложение — стартуем с исходных данных", () => {
    const storage = memoryStorage();
    storage.setItem(MOCK_LEARNING_STORAGE_KEY, "{ это не json");

    const learning = createMockLearningProvider({ storage, clock: fixedClock(START) });

    expect(learning.listDueCards(START).length).toBeGreaterThan(0);
  });

  it("неполный снапшот игнорируется", () => {
    const storage = memoryStorage();
    storage.setItem(MOCK_LEARNING_STORAGE_KEY, JSON.stringify({ completed: [] } as Partial<LearningSnapshot>));

    const learning = createMockLearningProvider({ storage, clock: fixedClock(START) });

    expect(learning.listCards().length).toBeGreaterThan(0);
  });
});
