import { invoke, isTauri } from "@tauri-apps/api/core";
import { createContext, useContext } from "react";
import { createMockLearningProvider, mockLearning, type LearningSnapshot } from "./mock/learning";
import type { Answers, ReviewRating } from "./types";

type Engine = ReturnType<typeof createMockLearningProvider>;
type PersistedLearning = { revision: number; snapshot: LearningSnapshot };

function createLearning(initial: Engine, initialRevision: number | null) {
  let engine = initial;
  let revision = initialRevision;
  let pending = Promise.resolve();
  const listeners = new Set<() => void>();

  function notify() {
    for (const listener of listeners) listener();
  }

  function mutate<T>(apply: (current: Engine) => T): Promise<T> {
    const work = pending.then(async () => {
      if (revision === null) {
        const value = apply(engine);
        notify();
        return value;
      }

      const snapshot = engine.getSnapshot();
      const staged = createMockLearningProvider({ snapshot });
      const value = apply(staged);
      const next = staged.getSnapshot();
      if (next === snapshot) return value;

      const previousCards = new Map(snapshot.cards.map((card) => [card.id, card]));
      const saved = await invoke<boolean>("save_learning", {
        course: engine.getCourse(),
        revision,
        snapshot: {
          completed: next.completed.filter((id) => !snapshot.completed.includes(id)),
          skipped: next.skipped.filter((id) => !snapshot.skipped.includes(id)),
          attempts: next.attempts.slice(snapshot.attempts.length),
          cards: next.cards.filter((card) => previousCards.get(card.id) !== card),
          reviews: next.reviews.slice(snapshot.reviews.length),
        },
      });
      if (!saved) {
        const latest = await invoke<PersistedLearning | null>("load_learning", { courseId: engine.getCourse().id });
        if (!latest) throw new Error("Не удалось обновить прогресс.");
        engine = createMockLearningProvider({ snapshot: latest.snapshot });
        revision = latest.revision;
        notify();
        throw new Error("Прогресс обновился в другом окне. Повтори действие.");
      }
      engine = staged;
      revision += 1;
      notify();
      return value;
    });
    pending = work.then(() => {}, () => {});
    return work;
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => engine.getSnapshot(),
    getCourse: () => engine.getCourse(),
    getRoadmap: () => engine.getRoadmap(),
    getCurrentLesson: () => engine.getCurrentLesson(),
    getLesson: (id: string) => engine.getLesson(id),
    getAttempts: (id: string) => engine.getAttempts(id),
    getDiagnostic: () => engine.getDiagnostic(),
    getExam: (moduleId: string) => engine.getExam(moduleId),
    listDueCards: (now?: Date) => engine.listDueCards(now),
    previewReview: (cardId: string, now?: Date) => engine.previewReview(cardId, now),
    submitDiagnostic: (answers: Answers, attemptId?: string) => mutate((current) => current.submitDiagnostic(answers, attemptId)),
    submitQuiz: (lessonId: string, answers: Answers, attemptId?: string) => mutate((current) => current.submitQuiz(lessonId, answers, attemptId)),
    submitExam: (moduleId: string, questionIds: string[], answers: Answers, attemptId?: string) =>
      mutate((current) => current.submitExam(moduleId, answers, attemptId, questionIds)),
    addCard: (draft: Parameters<Engine["addCard"]>[0]) => mutate((current) => current.addCard(draft)),
    reviewCard: (cardId: string, rating: ReviewRating) => mutate((current) => current.reviewCard(cardId, rating)),
  };
}

export type Learning = ReturnType<typeof createLearning>;

export async function openLearning(): Promise<Learning> {
  if (!isTauri()) return createLearning(mockLearning, null);

  const course = mockLearning.getCourse();
  const saved = await invoke<PersistedLearning | null>("load_learning", { courseId: course.id });
  if (saved) return createLearning(createMockLearningProvider({ snapshot: saved.snapshot }), saved.revision);

  // Import the previous desktop demo progress once, at initial SQLite creation.
  const snapshot = mockLearning.getSnapshot();
  const created = await invoke<boolean>("save_learning", {
    course, modules: mockLearning.getRoadmap(), revision: 0, snapshot,
  });
  if (created) return createLearning(createMockLearningProvider({ snapshot }), 1);

  const latest = await invoke<PersistedLearning | null>("load_learning", { courseId: course.id });
  if (!latest) throw new Error("Не удалось загрузить прогресс.");
  return createLearning(createMockLearningProvider({ snapshot: latest.snapshot }), latest.revision);
}

export const LearningContext = createContext<Learning | null>(null);

export function useLearning(): Learning {
  const learning = useContext(LearningContext);
  if (!learning) throw new Error("Хранилище обучения не подключено.");
  return learning;
}
