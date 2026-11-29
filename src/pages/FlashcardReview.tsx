import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";

type ReviewCard = {
  topic: string;
  question: string;
  answer: string;
  points: string[];
  source: string;
  interval: string;
};

const demoCards: ReviewCard[] = [
  {
    topic: "производные",
    question: "Чему равна производная x⁴?",
    answer: "4x³",
    points: [
      "Показатель 4 становится коэффициентом.",
      "Степень уменьшается на единицу: 4 − 1 = 3.",
    ],
    source: "Конспект «Степенные функции» · стр. 42",
    interval: "3 дня",
  },
  {
    topic: "производные",
    question: "Чему равна производная x²?",
    answer: "2x",
    points: [
      "Показатель 2 уходит в коэффициент.",
      "Степень становится равной 1, а x¹ — это просто x.",
    ],
    source: "Конспект «Степенные функции» · стр. 40",
    interval: "1 день",
  },
  {
    topic: "производные",
    question: "Чему равна производная sin x?",
    answer: "cos x",
    points: [
      "Табличное значение, выводится через предел отношения приращений.",
      "Знак не меняется: производная синуса — косинус, а не минус косинус.",
    ],
    source: "Конспект «Тригонометрические функции» · стр. 58",
    interval: "9 дней",
  },
];

const ratings = [
  { label: "Снова", interval: "< 10 мин" },
  { label: "Трудно", interval: "1 день" },
  { label: "Хорошо", interval: "3 дня" },
  { label: "Легко", interval: "9 дней" },
] as const;

export const initialReviewQueue = demoCards.map((_, index) => index);
const faceClassName = "panel col-start-1 row-start-1 flex min-h-52 flex-col px-5 py-4 backface-hidden sm:px-6 sm:py-4";
const faceControlClassName =
  "control inline-flex items-center bg-fill group-hover:bg-fill-hover group-has-[:focus-visible]:underline group-has-[:focus-visible]:underline-offset-4";

export function FlashcardReviewPage({ queue, setQueue }: {
  queue: number[];
  setQueue: Dispatch<SetStateAction<number[]>>;
}) {
  const [revealed, setRevealed] = useState(false);
  const sessionButton = useRef<HTMLButtonElement>(null);

  const total = demoCards.length;
  const completed = total - queue.length;
  const card = demoCards[queue[0]];
  const isDone = queue.length === 0;
  const wasDone = useRef(isDone);

  function rate(label: (typeof ratings)[number]["label"]) {
    setRevealed(false);
    setQueue((current) => {
      const [head, ...rest] = current;
      return label === "Снова" && head !== undefined ? [...rest, head] : rest;
    });
    sessionButton.current?.focus();
  }

  useEffect(() => {
    if (wasDone.current !== isDone) {
      wasDone.current = isDone;
      sessionButton.current?.focus();
    }
  }, [isDone]);

  useEffect(() => {
    if (isDone) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== "Space" || event.repeat || event.defaultPrevented) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        if (target.isContentEditable || target.closest("a, button, input, textarea, select, summary")) return;
      }
      event.preventDefault();
      setRevealed((value) => !value);
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isDone]);

  return (
    <div>
      <p className="mb-2 text-sm text-muted tabular-nums" role="status">
        {isDone ? `Повторено ${total} из ${total}` : `Осталось ${queue.length} из ${total}`}
      </p>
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

      {card ? (
        <section aria-label="Текущая карточка">
          <div className="group relative">
            <div key={queue[0]} className="perspective-[1400px] motion-safe:animate-card-in">
              <div
                className={`grid transform-3d motion-safe:transition-transform motion-safe:duration-[var(--card-flip-duration)] motion-safe:ease-[cubic-bezier(0.3,0.8,0.3,1)] ${revealed ? "rotate-y-180" : ""}`}
              >
                <div className={faceClassName} aria-hidden={revealed}>
                  <p className="text-sm text-review capitalize">{card.topic}</p>
                  <h2 className="mt-3 text-xl leading-snug font-semibold tracking-tight sm:text-2xl">
                    {card.question}
                  </h2>
                  <p className="mt-2 text-sm text-muted">Текущий интервал — {card.interval}</p>
                  <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-3" aria-hidden="true">
                    <span className={faceControlClassName}>
                      Показать ответ
                    </span>
                    <kbd className="rounded border border-line px-1.5 py-0.5 text-xs text-muted">Пробел</kbd>
                  </div>
                </div>

                <div id="card-answer" className={`${faceClassName} rotate-y-180 bg-review-soft`} aria-hidden={!revealed}>
                  <p className="text-sm text-review">Ответ</p>
                  <p className="mt-1 text-xl font-semibold">{card.answer}</p>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-relaxed">
                    {card.points.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                  <p className="mt-2 text-sm text-muted">{card.source}</p>
                  <div className="mt-auto pt-3" aria-hidden="true">
                    <span className={faceControlClassName}>
                      Показать вопрос
                    </span>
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
              {ratings.map((item) => (
                <button
                  key={item.label}
                  className="control flex flex-col items-start gap-0.5 active:bg-fill-hover motion-safe:transition-[background-color,translate] motion-safe:hover:-translate-y-px"
                  type="button"
                  onClick={() => rate(item.label)}
                >
                  <span>{item.label}</span>
                  <span className="text-xs text-muted tabular-nums">{item.interval}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="panel motion-safe:animate-deck-done" aria-labelledby="completion-title">
          <h2 id="completion-title" className="text-lg font-semibold">Все карточки повторены</h2>
          <button
            ref={sessionButton}
            className="control mt-4 bg-fill enabled:hover:bg-fill-hover"
            type="button"
            onClick={() => setQueue(initialReviewQueue)}
          >
            Пройти заново
          </button>
        </section>
      )}
    </div>
  );
}
