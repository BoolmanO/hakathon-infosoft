export type Option = { id: string; labelMd: string };

type QuestionBase = {
  id: string;
  promptMd: string;
  explanationMd: string;
  lessonId?: string;
};

export type ShortAnswerMode = "exact" | "numeric-equivalent";

export type Question = QuestionBase & (
  | { kind: "choice"; options: Option[]; correctOptionId: string }
  | { kind: "short"; acceptedAnswers: string[]; solutionMd: string; answerMode?: ShortAnswerMode }
);

export type QuestionView = Pick<QuestionBase, "id" | "promptMd"> & (
  | { kind: "choice"; options: Option[] }
  | { kind: "short"; answerMode?: ShortAnswerMode }
);

export type LessonThesis = { id: string; frontMd: string; backMd: string; keyPointMd?: string };

export type LearningAction = { href: string; label: string };

export type LessonTopic = {
  id: string;
  title: string;
  summary: string;
};

export type LessonCitation = { id: string; filename: string; page?: number };

export type LessonMaterial = {
  objectives: string[];
  contentMd: string;
  format?: "markdown" | "text";
  citations?: LessonCitation[];
  quiz: Question[];
  theses: LessonThesis[];
};

export type CourseLesson = LessonTopic & LessonMaterial;

export type CourseModule = {
  id: string;
  title: string;
  description: string;
  lessons: CourseLesson[];
  exam: { id: string; passingPercent: number; questions: Question[] };
};

export type CourseInfo = { id: string; title: string; description: string };
export type LessonStatus = "AVAILABLE" | "COMPLETED" | "SKIPPED_BY_DIAGNOSTIC";
export type ExamStatus = "LOCKED" | "AVAILABLE" | "FAILED" | "PASSED";

export type RoadmapLesson = LessonTopic & { status: LessonStatus };
export type RoadmapModule = Pick<CourseModule, "id" | "title" | "description"> & {
  order: number;
  lessons: RoadmapLesson[];
  completed: number;
  progress: number;
  exam?: { id: string; status: ExamStatus; passingPercent: number; bestScore: number | null };
};

export type AssessmentKind = "quiz" | "exam" | "diagnostic";
export type DiagnosticLevel = 1 | 2 | 3 | 4 | 5;
export type DiagnosticProfile = {
  known_topics: string[];
  weak_topics: string[];
  estimated_level: DiagnosticLevel;
};

export type AssessmentView = {
  id: string;
  kind: AssessmentKind;
  title: string;
  passingPercent: number;
  questions: QuestionView[];
};

// Choice answers contain the selected option ID. Short answers contain the typed text.
export type Answers = Record<string, string>;
export type GradedAnswer = {
  questionId: string;
  lessonId?: string;
  promptMd: string;
  answered: boolean;
  correct: boolean;
  submittedAnswer: string;
  submittedAnswerMd?: string;
  correctAnswerMd: string;
  explanationMd: string;
};

export type AssessmentResult = {
  attemptId: string;
  assessmentId: string;
  kind: AssessmentKind;
  submittedAt: string;
  percent: number;
  passed: boolean;
  answers: GradedAnswer[];
  addedCardIds: string[];
};

export type CardSource = "LESSON_THESIS" | "QUIZ_MISTAKE" | "EXAM_MISTAKE" | "MANUAL";
export type ReviewRating = 1 | 2 | 3 | 4;

export type ReviewSchedule = {
  dueAt: string;
  lastReviewAt: string | null;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  state: 0 | 1 | 2 | 3;
  /** Ступень интервалов: индекс в LEVEL_INTERVALS (1 день → 4 дня → 12 дней …). */
  level: number;
  /** Сколько оценок «Легко» подряд набрано на текущей ступени. */
  easyStreak: number;
};

export type Flashcard = {
  id: string;
  courseId: string;
  lessonId: string | null;
  moduleId: string | null;
  sourceType: CardSource;
  frontMd: string;
  backMd: string;
  createdAt: string;
  schedule: ReviewSchedule;
};

export type ReviewLog = { id: string; cardId: string; rating: ReviewRating; reviewedAt: string; nextDueAt: string };

export type LessonView = Omit<CourseLesson, "quiz"> & {
  moduleId: string;
  moduleTitle: string;
  number: number;
  status: LessonStatus;
  quiz: AssessmentView;
};
