import { invoke, isTauri } from "@tauri-apps/api/core";
import { createContext, useContext } from "react";
import type { LessonSourceProvider, LessonStage } from "@/lib/lesson-methodist";
import type { CoursePlan } from "@/lib/llm";
import { createMockLearningProvider, type CourseCatalog, type LearningSnapshot } from "./mock/learning";
import { createPlannedLessons } from "./planned-lessons";
import { createDemoSnapshot, demoCatalog } from "./demo-course";
import type { Answers, CourseInfo, ReviewRating } from "./types";

type Engine = ReturnType<typeof createMockLearningProvider>;
type PersistedLearning = { revision: number; snapshot: LearningSnapshot };
type LearningOptions = {
  catalog: CourseCatalog;
  prepareLesson?: (id: string, onStage?: (stage: LessonStage) => void) => Promise<void>;
  prepareExam?: (moduleId: string, variant: number, previousPrompts: string[]) => Promise<void>;
};

function createLearning(initial: Engine, initialRevision: number | null, options: LearningOptions) {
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
      const staged = createMockLearningProvider({ snapshot, catalog: options.catalog });
      const value = apply(staged);
      const next = staged.getSnapshot();
      if (next === snapshot) return value;

      const previousCards = new Map(snapshot.cards.map((card) => [card.id, card]));
      const nextCardIds = new Set(next.cards.map((card) => card.id));
      const saved = await invoke<boolean>("save_learning", {
        course: engine.getCourse(),
        revision,
        snapshot: {
          completed: next.completed.filter((id) => !snapshot.completed.includes(id)),
          skipped: next.skipped.filter((id) => !snapshot.skipped.includes(id)),
          attempts: next.attempts.slice(snapshot.attempts.length),
          cards: next.cards.filter((card) => previousCards.get(card.id) !== card),
          removedCardIds: snapshot.cards.filter(({ id }) => !nextCardIds.has(id)).map(({ id }) => id),
          reviews: next.reviews.slice(snapshot.reviews.length),
          knowledgeProfile: next.knowledgeProfile !== snapshot.knowledgeProfile ? next.knowledgeProfile : undefined,
        },
      });
      if (!saved) {
        const latest = await invoke<PersistedLearning | null>("load_learning", { courseId: engine.getCourse().id });
        if (!latest) throw new Error("Не удалось обновить прогресс.");
        engine = createMockLearningProvider({ snapshot: latest.snapshot, catalog: options.catalog });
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
    getNextLesson: () => engine.getNextLesson(),
    getCurrentLesson: () => engine.getCurrentLesson(),
    getLesson: (id: string) => engine.getLesson(id),
    async loadLesson(id: string, onStage?: (stage: LessonStage) => void) {
      await options.prepareLesson?.(id, onStage);
      return engine.getLesson(id);
    },
    getAttempts: (id: string) => engine.getAttempts(id),
    getExam: (moduleId: string) => engine.getExam(moduleId),
    async loadExam(moduleId: string, variant: number) {
      const attempts = engine.getExamAttempts(moduleId);
      if (!Number.isInteger(variant) || variant < 0 || variant > attempts.length) throw new Error("Вариант контрольной недоступен.");
      const previousPrompts = attempts[variant - 1]?.answers.map(({ promptMd }) => promptMd) ?? [];
      await options.prepareExam?.(moduleId, variant, previousPrompts);
      return engine.getExam(moduleId, variant);
    },
    listDueCards: (now?: Date) => engine.listDueCards(now),
    previewReview: (cardId: string, now?: Date) => engine.previewReview(cardId, now),
    submitQuiz: (lessonId: string, answers: Answers, attemptId?: string) => mutate((current) => current.submitQuiz(lessonId, answers, attemptId)),
    submitExam: (moduleId: string, questionIds: string[], answers: Answers, attemptId?: string) =>
      mutate((current) => current.submitExam(moduleId, answers, attemptId, questionIds)),
    addCard: (draft: Parameters<Engine["addCard"]>[0]) => mutate((current) => current.addCard(draft)),
    updateCard: (cardId: string, draft: Parameters<Engine["updateCard"]>[1]) =>
      mutate((current) => current.updateCard(cardId, draft)),
    deleteCard: (cardId: string) => mutate((current) => current.deleteCard(cardId)),
    reviewCard: (cardId: string, rating: ReviewRating) => mutate((current) => current.reviewCard(cardId, rating)),
  };
}

export type Learning = ReturnType<typeof createLearning>;

async function openCourse(initial: Engine, options: LearningOptions): Promise<Learning> {
  if (!isTauri()) return createLearning(initial, null, options);

  const course = initial.getCourse();
  const saved = await invoke<PersistedLearning | null>("load_learning", { courseId: course.id });
  if (saved) return createLearning(createMockLearningProvider({ snapshot: saved.snapshot, catalog: options.catalog }), saved.revision, options);

  const snapshot = initial.getSnapshot();
  const created = await invoke<boolean>("save_learning", {
    course, modules: initial.getRoadmap(), revision: 0, snapshot,
  });
  if (created) return createLearning(createMockLearningProvider({ snapshot, catalog: options.catalog }), 1, options);

  const latest = await invoke<PersistedLearning | null>("load_learning", { courseId: course.id });
  if (!latest) throw new Error("Не удалось загрузить прогресс.");
  return createLearning(createMockLearningProvider({ snapshot: latest.snapshot, catalog: options.catalog }), latest.revision, options);
}

export async function openPlannedLearning(course: CourseInfo, plan?: CoursePlan, getSources?: LessonSourceProvider): Promise<Learning> {
  const options = createPlannedLessons(course, plan, getSources);
  return openCourse(createMockLearningProvider({ catalog: options.catalog }), options);
}

let demoInMemory: Learning | undefined;

/** Demo content is baked into the app. No generator or source lookup is attached. */
export async function openDemoLearning(memoryOnly = false): Promise<{ learning: Learning; temporary: boolean }> {
  const options = { catalog: demoCatalog };
  const initial = () => createMockLearningProvider({ catalog: demoCatalog, snapshot: createDemoSnapshot() });
  const desktop = isTauri();
  if (desktop && !memoryOnly) {
    try {
      return { learning: await openCourse(initial(), options), temporary: false };
    } catch (error) {
      console.warn("Kerno using temporary demo progress", error);
    }
  }
  demoInMemory ??= createLearning(initial(), null, options);
  return { learning: demoInMemory, temporary: desktop };
}

export const LearningContext = createContext<Learning | null>(null);

export function useLearning(): Learning {
  const learning = useContext(LearningContext);
  if (!learning) throw new Error("Хранилище обучения не подключено.");
  return learning;
}
