import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FlashcardReviewPage } from "./FlashcardReview";
import { LearningContext, type Learning } from "@/providers/learning";
import { createMockLearningProvider, type LearningSnapshot } from "@/providers/mock/learning";
import { programmingModules } from "@/providers/mock/programming";
import type { CardSource, Flashcard, ReviewSchedule } from "@/providers/types";

const MINUTE = 60_000;
const DAY = 86_400_000;

const formatDue = (date: Date) =>
  new Intl.DateTimeFormat("ru", { dateStyle: "medium", timeStyle: "short" }).format(date);

function makeSchedule(dueAt: Date): ReviewSchedule {
  return {
    dueAt: dueAt.toISOString(),
    lastReviewAt: null,
    stability: 0,
    difficulty: 0,
    elapsedDays: 0,
    scheduledDays: 0,
    learningSteps: 0,
    reps: 0,
    lapses: 0,
    state: 0,
  };
}

function makeCard(id: string, sourceType: CardSource, dueAt: Date, moduleId: string | null): Flashcard {
  return {
    id,
    courseId: "programming-python",
    lessonId: moduleId ? programmingModules[0].lessons[0].id : null,
    moduleId,
    sourceType,
    frontMd: `Вопрос ${id}`,
    backMd: `Ответ ${id}`,
    createdAt: dueAt.toISOString(),
    schedule: makeSchedule(dueAt),
  };
}

/** Обёртка над движком с тем же публичным интерфейсом, что и настоящий провайдер. */
function makeLearning(snapshot: LearningSnapshot): Learning {
  const engine = createMockLearningProvider({ snapshot });
  return {
    subscribe: engine.subscribe,
    getSnapshot: engine.getSnapshot,
    getCourse: engine.getCourse,
    getRoadmap: engine.getRoadmap,
    getCurrentLesson: engine.getCurrentLesson,
    getLesson: engine.getLesson,
    getAttempts: engine.getAttempts,
    getDiagnostic: engine.getDiagnostic,
    getExam: engine.getExam,
    listDueCards: engine.listDueCards,
    previewReview: engine.previewReview,
    submitDiagnostic: async (answers, attemptId) => engine.submitDiagnostic(answers, attemptId),
    submitQuiz: async (lessonId, answers, attemptId) => engine.submitQuiz(lessonId, answers, attemptId),
    submitExam: async (moduleId, questionIds, answers, attemptId) =>
      engine.submitExam(moduleId, answers, attemptId, questionIds),
    addCard: async (draft) => engine.addCard(draft),
    reviewCard: async (cardId, rating) => engine.reviewCard(cardId, rating),
  };
}

function renderReview(snapshot: LearningSnapshot, queue: Flashcard[]) {
  const learning = makeLearning(snapshot);
  render(
    <LearningContext.Provider value={learning}>
      <FlashcardReviewPage queue={queue} />
    </LearningContext.Provider>,
  );
  return learning;
}

const emptySnapshot = (cards: Flashcard[]): LearningSnapshot => ({
  completed: [],
  skipped: [],
  attempts: [],
  cards,
  reviews: [],
});

describe("экран повторения", () => {
  it("показывает тег модуля у карточки из урока", () => {
    const moduleId = programmingModules[0].id;
    const card = makeCard("thesis", "LESSON_THESIS", new Date(Date.now() - MINUTE), moduleId);

    renderReview(emptySnapshot([card]), [card]);

    expect(screen.getByText(new RegExp(programmingModules[0].title))).toBeTruthy();
    expect(screen.getByText(/Модуль 1/)).toBeTruthy();
  });

  it("не показывает тег модуля у ручной карточки", () => {
    const card = makeCard("manual", "MANUAL", new Date(Date.now() - MINUTE), null);

    renderReview(emptySnapshot([card]), [card]);

    expect(screen.queryByText(/Модуль/)).toBeNull();
    expect(screen.getByText("Своя карточка")).toBeTruthy();
  });

  it("выводит четыре оценки с расчётными интервалами после раскрытия ответа", async () => {
    const card = makeCard("thesis", "LESSON_THESIS", new Date(Date.now() - MINUTE), programmingModules[0].id);
    renderReview(emptySnapshot([card]), [card]);

    fireEvent.click(screen.getByRole("button", { name: /Показать ответ/ }));

    await waitFor(() => expect(screen.getByRole("group", { name: "Оцените ответ" })).toBeTruthy());

    for (const label of ["Снова", "Трудно", "Хорошо", "Легко"]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
  });

  it("после оценки показывает будущее повторение, а не просроченную дату", async () => {
    const now = Date.now();
    const overdueAt = new Date(now - 3 * 60 * MINUTE);
    const futureAt = new Date(now + DAY);

    const overdue = makeCard("overdue", "LESSON_THESIS", overdueAt, programmingModules[0].id);
    const future = makeCard("future", "LESSON_THESIS", futureAt, programmingModules[0].id);

    renderReview(emptySnapshot([overdue, future]), [overdue]);

    fireEvent.click(screen.getByRole("button", { name: /Показать ответ/ }));
    await waitFor(() => expect(screen.getByText("Хорошо")).toBeTruthy());
    fireEvent.click(screen.getByText("Хорошо"));

    const status = await screen.findByText(/Ближайшее повторение/);

    // Главное: просроченная карточка не выдаётся за «ближайшую».
    expect(status.textContent).not.toContain(formatDue(overdueAt));
  });
});
