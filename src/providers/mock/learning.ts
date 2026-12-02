import type {
  Answers, AssessmentResult, CardSource, CourseLesson, CourseModule, Flashcard, LessonStatus,
  LessonThesis, LessonView, ReviewLog, ReviewRating, RoadmapModule,
} from "../types";
import { assessmentView, grade, type Assessment } from "./assessment";
import { programmingCourse, programmingModules } from "./programming";
import { newSchedule, nextSchedule, previewSchedule } from "./scheduler";

export const MOCK_LEARNING_STORAGE_KEY = "kerno.mock.programming.v1";

type MockStorage = Pick<Storage, "getItem" | "setItem">;
export type LearningSnapshot = {
  completed: string[];
  skipped: string[];
  attempts: AssessmentResult[];
  cards: Flashcard[];
  reviews: ReviewLog[];
};

type MockOptions = {
  storage?: MockStorage;
  clock?: () => Date;
  seedProgress?: boolean;
  snapshot?: LearningSnapshot;
};

type CardDraft = Pick<Flashcard, "frontMd" | "backMd"> & { lessonId?: string };

const allLessons = programmingModules.flatMap((module) => module.lessons.map((lesson, index) => ({
  module, lesson, number: index + 1,
})));
const modulesById = new Map(programmingModules.map((module) => [module.id, module]));
const lessonsById = new Map(allLessons.map((entry) => [entry.lesson.id, entry]));

const diagnostic: Assessment = {
  id: "programming-diagnostic",
  kind: "diagnostic",
  title: "Входная диагностика по Python",
  passingPercent: 70,
  questions: programmingModules.map(({ lessons }) => ({
    ...lessons[0].quiz[0],
    id: `diagnostic:${lessons[0].id}`,
    lessonId: lessons[0].id,
  })),
};

function requireModule(id: string) {
  const module = modulesById.get(id);
  if (!module) throw new Error("Модуль не найден.");
  return module;
}

function requireLesson(id: string) {
  const entry = lessonsById.get(id);
  if (!entry) throw new Error("Урок не найден.");
  return entry;
}

function lessonStatus(state: LearningSnapshot, id: string): LessonStatus {
  if (state.completed.includes(id)) return "COMPLETED";
  return state.skipped.includes(id) ? "SKIPPED_BY_DIAGNOSTIC" : "AVAILABLE";
}

/** Урок закрыт собственным прохождением или пропуском по диагностике. */
function isLessonDone(state: LearningSnapshot, id: string): boolean {
  return state.completed.includes(id) || state.skipped.includes(id);
}

/** Глава пройдена: закрыты все ветки и сдана контрольная. */
function moduleIsCleared(state: LearningSnapshot, module: CourseModule): boolean {
  return module.lessons.every(({ id }) => isLessonDone(state, id))
    && state.attempts.some((attempt) => attempt.assessmentId === module.exam.id && attempt.passed);
}

/** Глава открыта, когда пройдены уроки и контрольная всех предыдущих глав. */
function moduleIsOpen(state: LearningSnapshot, index: number): boolean {
  return programmingModules.slice(0, index).every((module) => moduleIsCleared(state, module));
}

/**
 * Ветка открыта, когда открыта её глава и закрыты все предыдущие ветки этой главы.
 * Так дерево растёт сверху вниз: следующая карточка не доступна, пока не сдана текущая.
 */
function lessonIsOpen(state: LearningSnapshot, module: CourseModule, index: number): boolean {
  return moduleIsOpen(state, programmingModules.indexOf(module))
    && module.lessons.slice(0, index).every(({ id }) => isLessonDone(state, id));
}

const statusCache = new WeakMap<LearningSnapshot, Map<string, LessonStatus>>();

/** Все статусы уроков курса с учётом последовательной разблокировки веток. */
function lessonStatusMap(state: LearningSnapshot): Map<string, LessonStatus> {
  const cached = statusCache.get(state);
  if (cached) return cached;

  const statuses = new Map<string, LessonStatus>();
  programmingModules.forEach((module) => {
    module.lessons.forEach(({ id }, index) => {
      if (state.completed.includes(id)) statuses.set(id, "COMPLETED");
      else if (state.skipped.includes(id)) statuses.set(id, "SKIPPED_BY_DIAGNOSTIC");
      else statuses.set(id, lessonIsOpen(state, module, index) ? "AVAILABLE" : "LOCKED");
    });
  });

  statusCache.set(state, statuses);
  return statuses;
}

function quizFor(lesson: CourseLesson): Assessment {
  return {
    id: `${lesson.id}:quiz`,
    kind: "quiz",
    title: `Мини-тест · ${lesson.title}`,
    passingPercent: 70,
    questions: lesson.quiz.map((question) => ({ ...question, lessonId: lesson.id })),
  };
}

function examFor(module: CourseModule, attemptCount: number): Assessment {
  const questions = attemptCount % 2 === 0
    ? module.exam.questions
    : [
      ...module.exam.questions.filter((question) => question.kind === "short"),
      module.exam.questions.find((question) => question.kind === "choice")!,
      ...module.lessons.map((lesson) => ({ ...lesson.quiz[0], lessonId: lesson.id })),
    ];

  return {
    id: module.exam.id,
    kind: "exam",
    title: `Контрольная · ${module.title}`,
    passingPercent: module.exam.passingPercent,
    questions,
  };
}

function makeCard(id: string, sourceType: CardSource, draft: CardDraft, now: Date): Flashcard {
  return {
    id,
    courseId: programmingCourse.id,
    lessonId: draft.lessonId ?? null,
    moduleId: draft.lessonId ? requireLesson(draft.lessonId).module.id : null,
    sourceType,
    frontMd: draft.frontMd,
    backMd: draft.backMd,
    createdAt: now.toISOString(),
    schedule: newSchedule(now),
  };
}

function thesisCard(lessonId: string, thesis: LessonThesis, now: Date) {
  return makeCard(`thesis:${lessonId}:${thesis.id}`, "LESSON_THESIS", { ...thesis, lessonId }, now);
}

function appendCards(cards: Flashcard[], candidates: Flashcard[]) {
  const seen = new Set(cards.map(({ id }) => id));
  return candidates.filter(({ id }) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

function initialState(now: Date, seedProgress: boolean): LearningSnapshot {
  const { lesson } = allLessons[0];
  return {
    completed: seedProgress ? [lesson.id] : [],
    skipped: [],
    attempts: [],
    cards: seedProgress ? lesson.theses.map((thesis) => thesisCard(lesson.id, thesis, now)) : [],
    reviews: [],
  };
}

function readState(storage: MockStorage | undefined, now: Date, seedProgress: boolean): LearningSnapshot {
  try {
    const raw = storage?.getItem(MOCK_LEARNING_STORAGE_KEY);
    if (raw) {
      const state = JSON.parse(raw) as LearningSnapshot | null;
      if (state && [state.completed, state.skipped, state.attempts, state.cards, state.reviews].every(Array.isArray)) {
        return state;
      }
    }
  } catch {
    // The mock starts from its fixture when its saved snapshot is unavailable.
  }
  return initialState(now, seedProgress);
}

export function createMockLearningProvider({
  storage,
  clock = () => new Date(),
  seedProgress = true,
  snapshot,
}: MockOptions = {}) {
  let state = snapshot ?? readState(storage, clock(), seedProgress);
  const listeners = new Set<() => void>();

  function commit(next: LearningSnapshot) {
    storage?.setItem(MOCK_LEARNING_STORAGE_KEY, JSON.stringify(next));
    state = next;
    for (const listener of listeners) listener();
  }

  function getRoadmap(): RoadmapModule[] {
    const statuses = lessonStatusMap(state);
    return programmingModules.map((module, index) => {
      const lessons = module.lessons.map(({ id, title, summary, quiz }) => ({
        id, title, summary, status: statuses.get(id) ?? "LOCKED", tasks: quiz.length,
      }));
      const completed = lessons.filter(({ status }) => status !== "AVAILABLE" && status !== "LOCKED").length;
      const attempts = getAttempts(module.exam.id);
      const passed = attempts.some((attempt) => attempt.passed);
      const locked = !moduleIsOpen(state, index);
      const unlocked = completed === lessons.length;

      return {
        id: module.id,
        title: module.title,
        description: module.description,
        order: index + 1,
        lessons,
        completed,
        locked,
        progress: Math.round(completed * 100 / lessons.length),
        exam: {
          id: module.exam.id,
          status: passed ? "PASSED" : locked || !unlocked ? "LOCKED" : attempts.length ? "FAILED" : "AVAILABLE",
          passingPercent: module.exam.passingPercent,
          bestScore: attempts.length ? Math.max(...attempts.map(({ percent }) => percent)) : null,
          tasks: module.exam.questions.length,
        },
      };
    });
  }

  function getLesson(id: string): LessonView {
    const { lesson, module, number } = requireLesson(id);
    return {
      ...lesson,
      moduleId: module.id,
      moduleTitle: module.title,
      number,
      status: lessonStatusMap(state).get(id) ?? "LOCKED",
      quiz: assessmentView(quizFor(lesson)),
    };
  }

  function getAttempts(assessmentId: string) {
    return state.attempts.filter((item) => item.assessmentId === assessmentId);
  }

  function moduleAttempts(module: CourseModule) {
    return getAttempts(module.exam.id);
  }

  function submit(assessment: Assessment, answers: Answers, attemptId: string) {
    const previous = state.attempts.find((attempt) => attempt.attemptId === attemptId);
    if (previous) {
      if (previous.assessmentId !== assessment.id) throw new Error("Номер попытки уже использован.");
      return previous;
    }

    const now = clock();
    const result = grade(assessment, answers, attemptId, now);
    const sourceType = assessment.kind === "exam" ? "EXAM_MISTAKE" : "QUIZ_MISTAKE";
    const mistakes = assessment.kind === "diagnostic" ? [] : result.answers
      .filter(({ answered, correct }) => answered && !correct)
      .map((answer) => makeCard(`${sourceType}:${assessment.id}:${answer.questionId}`, sourceType, {
        frontMd: answer.promptMd,
        backMd: `${answer.correctAnswerMd}\n\n${answer.explanationMd}`,
        lessonId: answer.lessonId,
      }, now));
    const lessonId = assessment.kind === "quiz" && result.passed ? assessment.questions[0]?.lessonId : undefined;
    const theses = lessonId ? requireLesson(lessonId).lesson.theses.map((thesis) => thesisCard(lessonId, thesis, now)) : [];
    const added = appendCards(state.cards, [...mistakes, ...theses]);
    result.addedCardIds = added.map(({ id }) => id);
    const skipped = assessment.kind === "diagnostic"
      ? [...new Set([...state.skipped, ...result.answers.flatMap(({ correct, lessonId }) =>
        correct && lessonId ? [lessonId] : [])])]
      : state.skipped;

    commit({
      ...state,
      skipped,
      completed: lessonId ? [...new Set([...state.completed, lessonId])] : state.completed,
      attempts: [...state.attempts, result],
      cards: [...state.cards, ...added],
    });
    return result;
  }

  function findCard(id: string) {
    const card = state.cards.find((card) => card.id === id);
    if (!card) throw new Error("Карточка не найдена.");
    return card;
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => state,
    getCourse: () => programmingCourse,
    getRoadmap,
    getLesson,
    getCurrentLesson() {
      const statuses = lessonStatusMap(state);
      const active = allLessons.find(({ lesson }) => statuses.get(lesson.id) === "AVAILABLE");
      return active ? getLesson(active.lesson.id) : null;
    },
    getDiagnostic: () => assessmentView(diagnostic),
    getQuiz: (lessonId: string) => assessmentView(quizFor(requireLesson(lessonId).lesson)),
    getExam(moduleId: string) {
      const module = requireModule(moduleId);
      return assessmentView(examFor(module, getAttempts(module.exam.id).length));
    },
    getAttempts,
    submitDiagnostic(answers: Answers, attemptId: string = crypto.randomUUID()) {
      return submit(diagnostic, answers, attemptId);
    },
    submitQuiz(lessonId: string, answers: Answers, attemptId: string = crypto.randomUUID()) {
      const status = lessonStatusMap(state).get(lessonId);
      if (status === "LOCKED") throw new Error("Ветка ещё закрыта: сначала пройди предыдущие карточки.");
      return submit(quizFor(requireLesson(lessonId).lesson), answers, attemptId);
    },
    submitExam(moduleId: string, answers: Answers, attemptId: string = crypto.randomUUID(), questionIds?: string[]) {
      const module = requireModule(moduleId);
      if (!moduleIsOpen(state, programmingModules.indexOf(module))) {
        throw new Error("Глава ещё закрыта: пройди уроки и контрольную предыдущих глав.");
      }
      if (module.lessons.some(({ id }) => !isLessonDone(state, id))) {
        throw new Error("Заверши или пропусти по диагностике все уроки модуля.");
      }
      const assessment = examFor(module, getAttempts(module.exam.id).length);
      const isResubmission = state.attempts.some((attempt) => attempt.attemptId === attemptId);
      if (questionIds && !isResubmission && (
        assessment.questions.length !== questionIds.length || assessment.questions.some(({ id }, index) => id !== questionIds[index])
      )) throw new Error("Вопросы контрольной обновились. Открой текущую попытку.");
      return submit(assessment, answers, attemptId);
    },
    addCard({ frontMd, backMd, lessonId }: CardDraft) {
      const draft = { frontMd: frontMd.trim(), backMd: backMd.trim(), lessonId };
      if (!draft.frontMd || !draft.backMd) throw new Error("Заполни вопрос и ответ.");
      const existing = state.cards.find((card) => card.sourceType === "MANUAL"
        && card.frontMd === draft.frontMd && card.backMd === draft.backMd && card.lessonId === (lessonId ?? null));
      if (existing) return existing;
      const card = makeCard(`manual:${crypto.randomUUID()}`, "MANUAL", draft, clock());
      commit({ ...state, cards: [...state.cards, card] });
      return card;
    },
    listCards: () => state.cards.slice(),
    listDueCards(now = clock()) {
      return state.cards
        .filter(({ schedule }) => Date.parse(schedule.dueAt) <= now.getTime())
        .sort((left, right) => left.schedule.dueAt.localeCompare(right.schedule.dueAt));
    },
    listReviewLogs: (cardId?: string) => state.reviews.filter((entry) => !cardId || entry.cardId === cardId),
    previewReview: (cardId: string, now = clock()) => previewSchedule(findCard(cardId).schedule, now),
    reviewCard(cardId: string, rating: ReviewRating, now = clock()) {
      const card = findCard(cardId);
      if (!([1, 2, 3, 4] as number[]).includes(rating)) throw new Error("Неизвестная оценка карточки.");
      if (Date.parse(card.schedule.dueAt) > now.getTime()) throw new Error("Срок повторения ещё не наступил.");
      const schedule = nextSchedule(card.schedule, rating, now);
      const updated = { ...card, schedule };
      const log: ReviewLog = {
        id: crypto.randomUUID(), cardId, rating, reviewedAt: now.toISOString(), nextDueAt: schedule.dueAt,
      };
      commit({
        ...state,
        cards: state.cards.map((item) => item.id === cardId ? updated : item),
        reviews: [...state.reviews, log],
      });
      return updated;
    },
  };
}

function browserStorage() {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export const mockLearning = createMockLearningProvider({ storage: browserStorage() });
