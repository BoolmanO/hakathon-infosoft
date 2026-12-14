import type {
  Answers, AssessmentResult, CardSource, CourseInfo, CourseLesson, CourseModule, DiagnosticProfile, Flashcard, LessonMaterial,
  LessonStatus, LessonThesis, LessonTopic, LessonView, Question, ReviewLog, ReviewRating, RoadmapLesson, RoadmapModule,
} from "../types";
import { assessmentView, grade, type Assessment } from "./assessment";
import { mistakeCardId } from "../mistake-cards";
import { newSchedule, nextSchedule, previewSchedule } from "./scheduler";

export type LearningSnapshot = {
  completed: string[];
  skipped: string[];
  attempts: AssessmentResult[];
  cards: Flashcard[];
  reviews: ReviewLog[];
  knowledgeProfile?: DiagnosticProfile | null;
};

export type CatalogModule = Pick<CourseModule, "id" | "title" | "description"> & {
  lessons: readonly (LessonTopic | CourseLesson)[];
  exam?: Omit<CourseModule["exam"], "questions"> & { questions?: Question[] };
};

export type CourseCatalog = {
  course: CourseInfo;
  modules: readonly CatalogModule[];
  getMaterial?: (lessonId: string) => LessonMaterial | undefined;
  getExamQuestions?: (moduleId: string, variant: number) => Question[] | undefined;
};

type MockOptions = {
  clock?: () => Date;
  snapshot?: LearningSnapshot;
  catalog: CourseCatalog;
};

type CardDraft = Pick<Flashcard, "frontMd" | "backMd"> & { lessonId?: string; moduleId?: string };

function lessonStatus(state: LearningSnapshot, id: string): LessonStatus {
  if (state.completed.includes(id)) return "COMPLETED";
  return state.skipped.includes(id) ? "SKIPPED_BY_DIAGNOSTIC" : "AVAILABLE";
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

function examFor(module: CatalogModule, variant: number, generatedQuestions?: Question[]): Assessment {
  const exam = module.exam;
  if (!exam) throw new Error("Контрольная недоступна для этого модуля.");
  const alternateChoice = exam.questions?.find((question) => question.kind === "choice");
  const questions = exam.questions && variant % 2 === 1
    ? [
      ...exam.questions.filter((question) => question.kind === "short"),
      ...(alternateChoice ? [alternateChoice] : []),
      ...module.lessons.flatMap((lesson) => "quiz" in lesson && lesson.quiz[0]
        ? [{ ...lesson.quiz[0], lessonId: lesson.id }]
        : []),
    ]
    : exam.questions ?? generatedQuestions;
  if (!questions?.length) throw new Error("Сначала открой контрольную, чтобы подготовить вопросы.");

  return {
    id: exam.id,
    kind: "exam",
    title: `Контрольная · ${module.title}`,
    passingPercent: exam.passingPercent,
    questions,
  };
}

function appendCards(cards: Flashcard[], candidates: Flashcard[]) {
  const seen = new Set(cards.map(({ id }) => id));
  return candidates.filter(({ id }) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

export function createMockLearningProvider({ clock = () => new Date(), snapshot, catalog }: MockOptions) {
  const { course, modules, getMaterial, getExamQuestions } = catalog;
  const allLessons = modules.flatMap((module) => module.lessons.map((lesson, index) => ({
    module, lesson, number: index + 1,
  })));
  const modulesById = new Map(modules.map((module) => [module.id, module]));
  const lessonsById = new Map(allLessons.map((entry) => [entry.lesson.id, entry]));
  let state: LearningSnapshot = snapshot ?? { completed: [], skipped: [], attempts: [], reviews: [], cards: [] };
  const listeners = new Set<() => void>();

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

  function materialize(topic: LessonTopic | CourseLesson): CourseLesson {
    if ("contentMd" in topic) return topic;
    const material = getMaterial?.(topic.id);
    if (!material) throw new Error("Сначала открой урок, чтобы загрузить материал.");
    return { ...topic, ...material };
  }

  function makeCard(id: string, sourceType: CardSource, draft: CardDraft, now: Date): Flashcard {
    return {
      id,
      courseId: course.id,
      lessonId: draft.lessonId ?? null,
      moduleId: draft.moduleId ?? (draft.lessonId ? requireLesson(draft.lessonId).module.id : null),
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

  function commit(next: LearningSnapshot) {
    state = next;
    for (const listener of listeners) listener();
  }

  function getRoadmap(): RoadmapModule[] {
    return modules.map((module, index) => {
      const lessons = module.lessons.map(({ id, title, summary }) => ({
        id, title, summary, status: lessonStatus(state, id),
      }));
      const completed = lessons.filter(({ status }) => status !== "AVAILABLE").length;

      return {
        id: module.id,
        title: module.title,
        description: module.description,
        order: index + 1,
        lessons,
        completed,
        progress: lessons.length ? Math.round(completed * 100 / lessons.length) : 0,
        exam: module.exam ? examProgress(module.exam, lessons.length > 0 && completed === lessons.length) : undefined,
      };
    });
  }

  function examProgress(exam: NonNullable<CatalogModule["exam"]>, unlocked: boolean): RoadmapModule["exam"] {
    const attempts = getAttempts(exam.id);
    const passed = attempts.some((attempt) => attempt.passed);
    return {
      id: exam.id,
      status: passed ? "PASSED" : !unlocked ? "LOCKED" : attempts.length ? "FAILED" : "AVAILABLE",
      passingPercent: exam.passingPercent,
      bestScore: attempts.length ? Math.max(...attempts.map(({ percent }) => percent)) : null,
    };
  }

  function getLesson(id: string): LessonView {
    const { lesson: topic, module, number } = requireLesson(id);
    const lesson = materialize(topic);
    return {
      ...lesson,
      moduleId: module.id,
      moduleTitle: module.title,
      number,
      status: lessonStatus(state, id),
      quiz: assessmentView(quizFor(lesson)),
    };
  }

  function getAttempts(assessmentId: string) {
    return state.attempts.filter((item) => item.assessmentId === assessmentId);
  }

  function priorAttempt(assessmentId: string, attemptId: string): AssessmentResult | undefined {
    const previous = state.attempts.find((attempt) => attempt.attemptId === attemptId);
    if (previous && previous.assessmentId !== assessmentId) throw new Error("Номер попытки уже использован.");
    return previous;
  }

  function submit(assessment: Assessment, answers: Answers, attemptId: string, examModuleId?: string) {
    const previous = priorAttempt(assessment.id, attemptId);
    if (previous) return previous;

    const now = clock();
    const result = grade(assessment, answers, attemptId, now);
    const sourceType = assessment.kind === "exam" ? "EXAM_MISTAKE" : "QUIZ_MISTAKE";
    const mistakes = result.answers
      .filter(({ answered, correct }) => answered && !correct)
      .map((answer) => makeCard(mistakeCardId(sourceType, assessment.id, answer.questionId), sourceType, {
        frontMd: answer.promptMd,
        backMd: `${answer.correctAnswerMd}\n\n${answer.explanationMd}`,
        lessonId: answer.lessonId,
        moduleId: examModuleId,
      }, now));
    const lessonId = assessment.kind === "quiz" && result.passed ? assessment.questions[0]?.lessonId : undefined;
    const theses = lessonId ? materialize(requireLesson(lessonId).lesson).theses.map((thesis) => thesisCard(lessonId, thesis, now)) : [];
    const added = appendCards(state.cards, [...mistakes, ...theses]);
    result.addedCardIds = added.map(({ id }) => id);

    // A repeat mistake is a new reason to revisit the existing card. Bring it
    // forward without duplicating it or discarding its FSRS/review history.
    const quizMistakeIds = sourceType === "QUIZ_MISTAKE" ? new Set(mistakes.map(({ id }) => id)) : null;
    const existing = quizMistakeIds?.size ? state.cards.map((card) =>
      quizMistakeIds.has(card.id) && Date.parse(card.schedule.dueAt) > now.getTime()
        ? { ...card, schedule: { ...card.schedule, dueAt: now.toISOString() } }
        : card) : state.cards;

    commit({
      ...state,
      completed: lessonId ? [...new Set([...state.completed, lessonId])] : state.completed,
      attempts: [...state.attempts, result],
      cards: [...existing, ...added],
    });
    return result;
  }

  function findCard(id: string) {
    const card = state.cards.find((card) => card.id === id);
    if (!card) throw new Error("Карточка не найдена.");
    return card;
  }

  function getNextLesson(): RoadmapLesson | null {
    const active = allLessons.find(({ lesson }) => lessonStatus(state, lesson.id) === "AVAILABLE");
    if (!active) return null;
    const { id, title, summary } = active.lesson;
    return { id, title, summary, status: "AVAILABLE" };
  }

  function requireUnlockedExam(moduleId: string) {
    const module = requireModule(moduleId);
    if (!module.exam) throw new Error("Контрольная недоступна для этого модуля.");
    if (!module.lessons.length || module.lessons.some(({ id }) => lessonStatus(state, id) === "AVAILABLE")) {
      throw new Error("Заверши уроки модуля, чтобы открыть контрольную.");
    }
    return { module, attempts: getAttempts(module.exam.id), assessmentId: module.exam.id };
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => state,
    getCourse: () => course,
    getRoadmap,
    getLesson,
    getNextLesson,
    getCurrentLesson(): LessonView | null {
      const next = getNextLesson();
      return next ? getLesson(next.id) : null;
    },
    getQuiz: (lessonId: string) => assessmentView(quizFor(materialize(requireLesson(lessonId).lesson))),
    getExamAttempts(moduleId: string) {
      return requireUnlockedExam(moduleId).attempts;
    },
    getExam(moduleId: string, variant?: number) {
      const { module, attempts } = requireUnlockedExam(moduleId);
      const index = variant ?? attempts.length;
      return assessmentView(examFor(module, index, getExamQuestions?.(moduleId, index)));
    },
    getAttempts,
    submitQuiz(lessonId: string, answers: Answers, attemptId: string = crypto.randomUUID()) {
      return submit(quizFor(materialize(requireLesson(lessonId).lesson)), answers, attemptId);
    },
    submitExam(moduleId: string, answers: Answers, attemptId: string = crypto.randomUUID(), questionIds?: string[]) {
      const { module, attempts, assessmentId } = requireUnlockedExam(moduleId);
      const previous = priorAttempt(assessmentId, attemptId);
      if (previous) return previous;

      const variant = attempts.length;
      const assessment = examFor(module, variant, getExamQuestions?.(moduleId, variant));
      if (questionIds && (
        assessment.questions.length !== questionIds.length || assessment.questions.some(({ id }, index) => id !== questionIds[index])
      )) throw new Error("Вопросы контрольной обновились. Открой текущую попытку.");
      return submit(assessment, answers, attemptId, moduleId);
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
    updateCard(cardId: string, draft: CardDraft) {
      const card = findCard(cardId);
      const frontMd = draft.frontMd.trim();
      const backMd = draft.backMd.trim();
      if (!frontMd || !backMd) throw new Error("Заполни вопрос и ответ.");
      const updated = { ...card, frontMd, backMd, lessonId: draft.lessonId ?? card.lessonId };
      commit({ ...state, cards: state.cards.map((item) => item.id === cardId ? updated : item) });
      return updated;
    },
    deleteCard(cardId: string) {
      findCard(cardId);
      commit({
        ...state,
        cards: state.cards.filter((item) => item.id !== cardId),
        reviews: state.reviews.filter((entry) => entry.cardId !== cardId),
      });
    },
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
