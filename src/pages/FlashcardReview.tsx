import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  loadDueFlashcardsFromDb,
  newCardState,
  previewIntervals,
  Rating,
  recordReviewInDb,
  reviewCard,
  seedTestFlashcardInDb,
  type FlashcardRow,
  type FsrsCardState,
  type Grade,
} from "../services/fsrs";


type ReviewCard = {
  id: string;
  course_id: string;
  lesson_id: string | null;
  source_type: string;
  topic: string;
  question: string;
  answer: string;
  points: string[];
  source: string;
  fsrs: FsrsCardState;
};


function createInitialCards(): ReviewCard[] {
  const now = new Date();
  return [
    {
      id: "demo-1",
      course_id: "demo-course",
      lesson_id: null,
      source_type: "EXAM_MISTAKE",
      topic: "производные",
      question: "Чему равна производная x⁴?",
      answer: "4x³",
      points: [
        "Показатель 4 становится коэффициентом.",
        "Степень уменьшается на единицу: 4 − 1 = 3.",
      ],
      source: "Конспект «Степенные функции» · стр. 42",
      fsrs: newCardState(now),
    },
    {
      id: "demo-2",
      course_id: "demo-course",
      lesson_id: null,
      source_type: "KEY_TAKEAWAY",
      topic: "производные",
      question: "Чему равна производная x²?",
      answer: "2x",
      points: [
        "Показатель 2 уходит в коэффициент.",
        "Степень становится равной 1, а x¹ — это просто x.",
      ],
      source: "Конспект «Степенные функции» · стр. 40",
      fsrs: newCardState(now),
    },
    {
      id: "demo-3",
      course_id: "demo-course",
      lesson_id: null,
      source_type: "KEY_TAKEAWAY",
      topic: "производные",
      question: "Чему равна производная sin x?",
      answer: "cos x",
      points: [
        "Табличное значение, выводится через предел отношения приращений.",
        "Знак не меняется: производная синуса — косинус, а не минус косинус.",
      ],
      source: "Конспект «Тригонометрические функции» · стр. 58",
      fsrs: newCardState(now),
    },
  ];
}


function mapDbRowToReviewCard(row: FlashcardRow): ReviewCard {
  const lines = row.back_md
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  return {
    id: row.id,
    course_id: row.course_id,
    lesson_id: row.lesson_id,
    source_type: row.source_type,
    topic:
      row.source_type === "EXAM_MISTAKE"
        ? "ошибка контрольной"
        : row.source_type === "KEY_TAKEAWAY"
          ? "ключевой тезис"
          : "повторение",
    question: row.front_md,
    answer: lines.at(0) ?? row.back_md,
    points: lines.slice(1),
    source: "База знаний Kerno (SQLite)",
    fsrs: {
      due: row.due,
      stability: row.stability,
      difficulty: row.difficulty,
      elapsed_days: row.elapsed_days,
      scheduled_days: row.scheduled_days,
      reps: row.reps,
      lapses: row.lapses,
      state: row.state,
      last_review: row.last_review,
      learning_steps: row.learning_steps,
    },
  };
}



const ratings = [
  { grade: Rating.Again as Grade, label: "Снова" },
  { grade: Rating.Hard as Grade, label: "Трудно" },
  { grade: Rating.Good as Grade, label: "Хорошо" },
  { grade: Rating.Easy as Grade, label: "Легко" },
] as const;

export const initialReviewQueue = [0, 1, 2];

const faceClassName =
  "panel col-start-1 row-start-1 flex min-h-52 flex-col px-5 py-4 backface-hidden sm:px-6 sm:py-4";
const faceControlClassName =
  "control inline-flex items-center bg-fill group-hover:bg-fill-hover group-has-[:focus-visible]:underline group-has-[:focus-visible]:underline-offset-4";

function formatNextDue(date: Date): string {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function FlashcardReviewPage({
  queue,
  setQueue,
}: {
  queue: number[];
  setQueue: Dispatch<SetStateAction<number[]>>;
}) {
  const [cards, setCards] = useState<ReviewCard[]>(() => createInitialCards());
  const [isDbBacked, setIsDbBacked] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<{ label: string; dueText: string } | null>(null);
  const sessionButton = useRef<HTMLButtonElement>(null);

  const loadFromSqlite = useCallback(async () => {
    try {
      const dbRows = await loadDueFlashcardsFromDb();
      if (dbRows.length > 0) {
        const mapped = dbRows.map(mapDbRowToReviewCard);
        setCards(mapped);
        setIsDbBacked(true);
        setQueue(mapped.map((_, index) => index));
      }
    } catch {
      // Остаёмся на демо-колоде, если БД ещё пуста или открыто вне Tauri
    }
  }, [setQueue]);

  useEffect(() => {
    void loadFromSqlite();
  }, [loadFromSqlite]);

  const total = cards.length;
  const completed = total - queue.length;
  const currentIndex = queue.at(0);
  const card = currentIndex !== undefined ? cards[currentIndex] : undefined;
  const isDone = queue.length === 0;
  const wasDone = useRef(isDone);

  const intervals = useMemo(() => (card ? previewIntervals(card.fsrs) : null), [card]);

  const rate = useCallback(
    async (grade: Grade, label: (typeof ratings)[number]["label"]) => {
      if (currentIndex === undefined || !card) return;
      const now = new Date();
      const { state: nextFsrs } = reviewCard(card.fsrs, grade, now);

      if (isDbBacked) {
        try {
          await recordReviewInDb(
            {
              ...nextFsrs,
              id: card.id,
              course_id: card.course_id,
              lesson_id: card.lesson_id,
              front_md: card.question,
              back_md: [card.answer, ...card.points].join("\n"),
              source_type: card.source_type,
            },
            grade,
            now,
          );
        } catch (error) {
          console.error("Ошибка сохранения оценки в kerno.db:", error);
        }
      }

      setRevealed(false);
      setLastFeedback({
        label,
        dueText: formatNextDue(nextFsrs.due),
      });

      setCards((prev) =>
        prev.map((item, idx) => (idx === currentIndex ? { ...item, fsrs: nextFsrs } : item)),
      );

      setQueue((current) => {
        const [head, ...rest] = current;
        return grade === Rating.Again && head !== undefined ? [...rest, head] : rest;
      });

      sessionButton.current?.focus();
    },
    [card, currentIndex, isDbBacked, setQueue],
  );

  useEffect(() => {
    if (wasDone.current !== isDone) {
      wasDone.current = isDone;
      sessionButton.current?.focus();
    }
  }, [isDone]);

  useEffect(() => {
    if (isDone) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat || event.defaultPrevented) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        if (target.isContentEditable || target.closest("a, button, input, textarea, select, summary")) {
          return;
        }
      }

      if (event.code === "Space") {
        event.preventDefault();
        setRevealed((value) => !value);
        return;
      }

      if (revealed && ["1", "2", "3", "4"].includes(event.key)) {
        const item = ratings[Number(event.key) - 1];
        if (item) {
          event.preventDefault();
          void rate(item.grade, item.label);
        }
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isDone, revealed, rate]);


  useEffect(() => {
    if (wasDone.current !== isDone) {
      wasDone.current = isDone;
      sessionButton.current?.focus();
    }
  }, [isDone]);

  useEffect(() => {
    if (isDone) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat || event.defaultPrevented) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        if (target.isContentEditable || target.closest("a, button, input, textarea, select, summary")) {
          return;
        }
      }

      if (event.code === "Space") {
        event.preventDefault();
        setRevealed((value) => !value);
        return;
      }

      if (revealed && ["1", "2", "3", "4"].includes(event.key)) {
        const item = ratings[Number(event.key) - 1];
        if (item) {
          event.preventDefault();
          rate(item.grade, item.label);
        }
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isDone, revealed, rate]);

    return (
    <div>
            <div className="mb-2 flex items-center justify-between gap-2 text-sm text-muted tabular-nums">
        <p role="status">
          {isDone ? `Повторено ${total} из ${total}` : `Осталось ${queue.length} из ${total}`}
        </p>
        <span>{total === 0 ? 100 : Math.round((completed / total) * 100)}%</span>
      </div>


      <div
        className="mb-4 h-1 overflow-hidden rounded-full bg-line"
        role="progressbar"
        aria-label="Прогресс повторения"
        aria-valuenow={completed}
        aria-valuemax={total}
      >
        <div
          className="h-full rounded-full bg-review motion-safe:transition-[width] motion-safe:duration-500 motion-safe:ease-out"
          style={{ width: `${(completed / total) * 100}%` }}
        />
      </div>

      {lastFeedback && (
        <div
          role="status"
          className="panel mb-4 flex items-center justify-between gap-3 bg-review-soft px-4 py-2.5 text-sm"
        >
          <p>
            Закрепили («<span className="font-semibold">{lastFeedback.label}</span>») — напомним{" "}
            <span className="font-semibold text-review">{lastFeedback.dueText}</span>, чтобы перенести в долговременную память
          </p>
          <button
            type="button"
            onClick={() => setLastFeedback(null)}
            className="text-xs text-muted hover:text-ink"
            aria-label="Скрыть уведомление"
          >
            
          </button>
        </div>
      )}

      {card && intervals ? (
        <section aria-label="Текущая карточка">
          <div className="group relative">
            <div key={currentIndex} className="perspective-[1400px] motion-safe:animate-card-in">
              <div
                className={`grid transform-3d motion-safe:transition-transform motion-safe:duration-[var(--card-flip-duration)] motion-safe:ease-[cubic-bezier(0.3,0.8,0.3,1)] ${revealed ? "rotate-y-180" : ""}`}
              >
                <div className={faceClassName} aria-hidden={revealed}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm text-review capitalize">{card.topic}</p>
                    <span className="text-xs text-muted tabular-nums">
                      повторений: {card.fsrs.reps}
                    </span>
                  </div>
                  <h2 className="mt-3 text-xl leading-snug font-semibold tracking-tight sm:text-2xl">
                    {card.question}
                  </h2>
                  <div
                    className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-3"
                    aria-hidden="true"
                  >
                    <span className={faceControlClassName}>Показать ответ</span>
                    <kbd className="rounded border border-line px-1.5 py-0.5 text-xs text-muted">
                      Пробел
                    </kbd>
                  </div>
                </div>

                <div
                  id="card-answer"
                  className={`${faceClassName} rotate-y-180 bg-review-soft`}
                  aria-hidden={!revealed}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-base font-semibold text-review">Ответ :</p>
                  </div>  
                  <p className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
                    {card.answer}
                  </p>
                  <ul className="mt-2.5 list-disc space-y-1 pl-4 text-sm leading-relaxed">
                    {card.points.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                  <p className="mt-2 text-sm text-muted">
                     Оптимальный интервал повторения {intervals[Rating.Good]}
                  </p>
                  <div className="mt-auto pt-3" aria-hidden="true">
                    <span className={faceControlClassName}>Показать вопрос</span>
                  </div>
                </div>
              </div>
            </div>

            <button
              ref={sessionButton}
              className="absolute inset-0 cursor-pointer rounded-xl"
              type="button"
              aria-expanded={revealed}
              aria-controls="card-answer"
              aria-keyshortcuts="Space"
              onClick={() => setRevealed((value) => !value)}
            >
              <span className="sr-only">{revealed ? "Показать вопрос" : "Показать ответ"}</span>
            </button>
          </div>

          {revealed && (
            <div
              className="mt-3 grid grid-cols-2 gap-2 motion-safe:animate-ratings-in sm:grid-cols-4"
              role="group"
              aria-label="Оцените ответ"
            >
              {ratings.map((item, idx) => (
                <button
                  key={item.label}
                  className="control flex flex-col items-start gap-0.5 active:bg-fill-hover motion-safe:transition-[background-color,translate] motion-safe:hover:-translate-y-px"
                  type="button"
                  onClick={() => rate(item.grade, item.label)}
                >
                  <span>
                    {idx + 1}. {item.label}
                  </span>
                  <span className="text-xs text-muted tabular-nums">{intervals[item.grade]}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="panel motion-safe:animate-deck-done" aria-labelledby="completion-title">
          <h2 id="completion-title" className="text-lg font-semibold">
            Все карточки повторены
          </h2>
          <p className="mt-1 text-sm text-muted">
            Мы напомним о каждой карточке в нужный момент, чтобы ничего не забылось.
          </p>
          <button
            type="button"
            className="control text-xs"
            onClick={async () => {
              try {
                await seedTestFlashcardInDb();
                await loadFromSqlite();
              } catch (err) {
                console.error("Ошибка теста БД:", err);
                setLastFeedback({
                  label: "Ошибка БД",
                  dueText: String(err),
                });
              }
            }}
          >
            + Тест записи в БД
          </button>


          <button
            ref={sessionButton}
            className="control mt-4 bg-fill enabled:hover:bg-fill-hover"
            type="button"
            onClick={() => {
              setCards(createInitialCards());
              setLastFeedback(null);
              setQueue(initialReviewQueue);
            }}
          >
            Пройти заново
          </button>
        </section>
      )}
    </div>
  );
}
