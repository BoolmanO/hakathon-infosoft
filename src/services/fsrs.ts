import Database from "@tauri-apps/plugin-sql";
import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
  State,
  type Card,
  type Grade,
  type RecordLogItem,
} from "ts-fsrs";


/**
 * Сервис повторений поверх ts-fsrs.
 * Состояние карточки хранится плоско, в колонках таблицы flashcards.
 */

const scheduler = fsrs(
  generatorParameters({
    enable_fuzz: false,
    enable_short_term: true,
    learning_steps: ["25m", "1d"],
    relearning_steps: ["20m"],
  }),
);


/** Поля FSRS, которые лежат в таблице flashcards. */
export type FsrsCardState = {
  due: Date;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  state: State;
  last_review?: Date;
  learning_steps: number;
};


export interface FlashcardRow extends FsrsCardState {
  id: string;
  course_id: string;
  lesson_id: string | null;
  front_md: string;
  back_md: string;
  source_type: string;
}

export interface ReviewLogRow {
  card_id: string;
  rating: number;
  reviewed_at: string;
}

function normalizeState(raw: number): State {
  if (raw === State.Learning || raw === State.Review || raw === State.Relearning) {
    return raw;
  }
  return State.New;
}

/** Новая карточка: пустое состояние FSRS на момент создания. */
export function newCardState(now: Date = new Date()): FsrsCardState {
  const card = createEmptyCard(now);
  return {
    due: card.due,
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: 0,
    scheduled_days: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review,
    learning_steps: card.learning_steps,
  };
}

function toCard(state: FsrsCardState): Card {
  return {
    due: state.due,
    stability: state.stability,
    difficulty: state.difficulty,
    elapsed_days: state.elapsed_days,
    scheduled_days: state.scheduled_days,
    reps: state.reps,
    lapses: state.lapses,
    state: normalizeState(state.state),
    last_review: state.last_review,
    learning_steps: state.learning_steps,
  };
}


function fromCard(card: Card, elapsedDays = 0): FsrsCardState {
  return {
    due: card.due,
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: elapsedDays,
    scheduled_days: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review,
    learning_steps: card.learning_steps,
  };
}


/** Применить оценку пользователя и вернуть новое состояние + запись лога. */
export function reviewCard(
  state: FsrsCardState,
  grade: Grade,
  now: Date = new Date(),
): { state: FsrsCardState; log: ReviewLogRow } {
  const result: RecordLogItem = scheduler.next(toCard(state), now, grade);
  return {
    state: fromCard(result.card),
    log: {
      card_id: "",
      rating: result.log.rating,
      reviewed_at: result.log.review.toISOString(),
    },
  };
}

/** Предпросмотр интервалов для кнопок оценки. */
export function previewIntervals(
  state: FsrsCardState,
  now: Date = new Date(),
): Record<Grade, string> {
  const card = toCard(state);
  const grades: Grade[] = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy];
  const out = {} as Record<Grade, string>;
  for (const grade of grades) {
    const result = scheduler.next(card, now, grade);
    out[grade] = formatInterval(result.card.scheduled_days, result.card.due, now);
  }
  return out;
}

/** Человекочитаемый интервал на русском. */
export function formatInterval(scheduledDays: number, due: Date, now: Date): string {
  if (scheduledDays >= 1) {
    const days = Math.round(scheduledDays);
    if (days === 1) return "1 день";
    if (days >= 2 && days <= 4) return `${days} дня`;
    return `${days} дней`;
  }
  const minutes = Math.max(1, Math.round((due.getTime() - now.getTime()) / 60000));
  if (minutes < 60) {
    return `${minutes} мин`;
  }
  const hours = Math.round(minutes / 60);
  if (hours === 1) return "1 час";
  if (hours >= 2 && hours <= 4) return `${hours} часа`;
  return `${hours} часов`;
}

export function isDue(state: FsrsCardState, now: Date = new Date()): boolean {
  return state.due.getTime() <= now.getTime();
}

// ============================================================================
// Методы работы с SQLite (kerno.db) для сохранения прогресса и ошибок тестов
// ============================================================================

interface DbFlashcardRow {
  id: string;
  course_id: string;
  lesson_id: string | null;
  front_md: string;
  back_md: string;
  source_type: string;
  due_at: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  state: number;
  last_review: string | null;
}

/** Загружает карточки из SQLite, у которых наступил срок повторения (due_at <= now). */
export async function loadDueFlashcardsFromDb(
  courseId?: string,
  now: Date = new Date(),
): Promise<FlashcardRow[]> {
  const db = await Database.load("sqlite:kerno.db");
  const isoNow = now.toISOString();

  const rows = courseId
    ? await db.select<DbFlashcardRow[]>(
        `SELECT * FROM flashcards WHERE course_id = $1 AND due_at <= $2 ORDER BY due_at ASC`,
        [courseId, isoNow],
      )
    : await db.select<DbFlashcardRow[]>(
        `SELECT * FROM flashcards WHERE due_at <= $1 ORDER BY due_at ASC`,
        [isoNow],
      );

  return rows.map((row) => ({
    id: row.id,
    course_id: row.course_id,
    lesson_id: row.lesson_id,
    front_md: row.front_md,
    back_md: row.back_md,
    source_type: row.source_type,
    due: new Date(row.due_at),
    stability: row.stability,
    difficulty: row.difficulty,
    elapsed_days: row.elapsed_days,
    scheduled_days: row.scheduled_days,
    reps: row.reps,
    lapses: row.lapses,
    state: normalizeState(row.state),
    last_review: row.last_review ? new Date(row.last_review) : undefined,
    learning_steps: 0,
  }));
}


export async function saveFlashcardRow(row: FlashcardRow): Promise<void> {
  const db = await Database.load("sqlite:kerno.db");
  await db.execute(
    `INSERT INTO flashcards (
      id, course_id, lesson_id, front_md, back_md, source_type,
      due_at, stability, difficulty, elapsed_days, scheduled_days,
      reps, lapses, state, last_review
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
    ON CONFLICT(id) DO UPDATE SET
      due_at = excluded.due_at,
      stability = excluded.stability,
      difficulty = excluded.difficulty,
      elapsed_days = excluded.elapsed_days,
      scheduled_days = excluded.scheduled_days,
      reps = excluded.reps,
      lapses = excluded.lapses,
      state = excluded.state,
      last_review = excluded.last_review`,
    [
      row.id,
      row.course_id,
      row.lesson_id,
      row.front_md,
      row.back_md,
      row.source_type,
      row.due.toISOString(),
      row.stability,
      row.difficulty,
      row.elapsed_days,
      row.scheduled_days,
      row.reps,
      row.lapses,
      row.state,
      row.last_review ? row.last_review.toISOString() : null,
    ],
  );
}

export async function recordReviewInDb(
  row: FlashcardRow,
  grade: Grade,
  reviewedAt: Date = new Date(),
): Promise<void> {
  const db = await Database.load("sqlite:kerno.db");
  await saveFlashcardRow(row);
  await db.execute(
    `INSERT INTO review_logs (id, card_id, rating, reviewed_at) VALUES ($1, $2, $3, $4)`,
    [crypto.randomUUID(), row.id, grade, reviewedAt.toISOString()],
  );
}

export async function createCardFromExamMistake(params: {
  courseId: string;
  lessonId?: string | null;
  questionPrompt: string;
  correctAnswer: string;
  explanation: string;
}): Promise<FlashcardRow> {
  const state = newCardState();
  const row: FlashcardRow = {
    ...state,
    id: crypto.randomUUID(),
    course_id: params.courseId,
    lesson_id: params.lessonId ?? null,
    front_md: params.questionPrompt,
    back_md: `${params.correctAnswer}. ${params.explanation}`,
    source_type: "EXAM_MISTAKE",
  };
  await saveFlashcardRow(row);
  return row;
}

export { Rating, State };
export type { Grade };


/** Тестовая функция для проверки реальной записи в kerno.db */
export async function seedTestFlashcardInDb(): Promise<void> {
  const db = await Database.load("sqlite:kerno.db");
  const nowIso = new Date().toISOString();

  // Создаём родительский курс, чтобы выполнилось ограничение FOREIGN KEY (course_id)
  await db.execute(
    `INSERT OR IGNORE INTO courses (id, title, goal, status, created_at)
     VALUES ($1, $2, $3, $4, $5)`,
    ["test-course", "Тестовый курс FSRS", "Проверка SQLite", "ACTIVE", nowIso],
  );

  await createCardFromExamMistake({
    courseId: "test-course",
    questionPrompt: "Тест SQLite: чему равна производная ln(x)?",
    correctAnswer: "1/x",
    explanation: "Стандартная табличная производная натурального логарифма.",
  });
}
