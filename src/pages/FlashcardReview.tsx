import { useCallback, useEffect, useState } from "react";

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
  { label: "Снова", interval: "< 10 мин", tone: "again" },
  { label: "Трудно", interval: "1 день", tone: "hard" },
  { label: "Хорошо", interval: "3 дня", tone: "good" },
  { label: "Легко", interval: "9 дней", tone: "easy" },
] as const;

const chipBaseClass =
  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold";
const faceClass =
  "col-start-1 row-start-1 flex flex-col overflow-hidden rounded-2xl border bg-paper p-[clamp(1rem,4vw,1.375rem)] shadow-[0_14px_34px_-24px_rgba(20,23,27,0.45)] backface-hidden";
const ratingClass =
  "flex flex-col items-center gap-px rounded-xl border border-line bg-paper px-1.5 py-2 text-ink transition duration-150 hover:-translate-y-px hover:shadow-[0_6px_14px_-8px_rgba(20,23,27,0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action motion-reduce:hover:translate-y-0";
const ratingToneClass: Record<(typeof ratings)[number]["tone"], string> = {
  again: "hover:border-action/45 hover:bg-selected/60 hover:text-action",
  hard: "hover:border-action/45 hover:bg-selected/60 hover:text-action",
  good: "hover:border-action/45 hover:bg-selected/60 hover:text-action",
  easy: "border-action/35 bg-selected/40",
};

export function FlashcardReviewPage() {
  const [queue, setQueue] = useState(() => demoCards.map((_, index) => index));
  const [flipped, setFlipped] = useState(false);
  const [rating, setRating] = useState<string | null>(null);

  const total = demoCards.length;
  const shown = total - queue.length + 1;
  const progress = Math.round(((shown - 1) / total) * 100);
  const cardIndex = queue[0];
  const card = cardIndex === undefined ? undefined : demoCards[cardIndex];
  const isDone = queue.length === 0;

  const rate = useCallback(
    (label: (typeof ratings)[number]["label"]) => {
      if (cardIndex === undefined) return;
      setRating(label);
      setFlipped(false);
      setQueue((current) => {
        const [head, ...rest] = current;
        return label === "Снова" ? [...rest, head] : rest;
      });
      window.setTimeout(() => setRating(null), 420);
    },
    [cardIndex],
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== "Space" && event.key !== " ") return;
      if (event.repeat) return;
      const tag = (event.target as HTMLElement | null)?.tagName ?? "";
      if (/input|textarea|select|summary|button/i.test(tag)) return;
      if (isDone) return;
      event.preventDefault();
      setFlipped((value) => !value);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isDone]);

  return (
    <main className="page-container py-[clamp(1.5rem,6vh,3rem)]">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h1 className="text-[clamp(1.75rem,5vw,2.5rem)] font-bold tracking-[-0.045em]">
          Карточки повторения
        </h1>
        <span className="text-[0.875rem] leading-normal font-semibold text-muted" role="status">
          {isDone ? "Колода закрыта" : `Осталось ${queue.length} из ${total}`}
        </span>
      </div>

      <div className="mb-3 flex items-center gap-3 text-[0.75rem] text-muted">
        <span className="shrink-0 font-semibold tabular-nums">
          {isDone ? "Готово" : `Карточка ${Math.min(shown, total)} из ${total}`}
        </span>
        <span className="h-1 max-w-[150px] flex-1 overflow-hidden rounded-full bg-line">
          <span
            className="block h-full rounded-full bg-action transition-[width] duration-500 ease-out motion-reduce:transition-none"
            style={{ width: `${isDone ? 100 : progress}%` }}
          />
        </span>
        <span className="shrink-0">~3 мин</span>
      </div>

      {card ? (
        <section aria-label="Текущая карточка">
          <div className="perspective-[1400px]">
            <div
              role="button"
              tabIndex={0}
              aria-pressed={flipped}
              aria-label={flipped ? "Показать вопрос" : "Показать ответ"}
              onClick={() => setFlipped((value) => !value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  setFlipped((value) => !value);
                }
              }}
              key={cardIndex}
              className={`relative grid min-h-[15.5rem] cursor-pointer transform-3d transition-transform duration-[580ms] ease-[cubic-bezier(0.3,0.8,0.3,1)] outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-action motion-reduce:transition-none ${
                flipped ? "rotate-y-180" : ""
              }`}
            >
              {/* лицевая сторона — вопрос */}
              <div className={`${faceClass} border-line animate-card-in`}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className={`${chipBaseClass} bg-selected text-action ring-1 ring-line`}>
                    {card.topic}
                  </span>
                  <span className={`${chipBaseClass} text-muted ring-1 ring-line`}>
                    пробел — перевернуть
                  </span>
                </div>
                <p className="flex flex-1 items-center py-2 text-[clamp(1.0625rem,3.4vw,1.25rem)] leading-snug font-semibold tracking-[-0.015em]">
                  {card.question}
                </p>
                <p className="mt-auto flex items-center gap-1.5 border-t border-line/70 pt-3 text-[0.6875rem] text-muted">
                  Из конспекта · <span className="font-semibold">{card.interval}</span>
                </p>
              </div>

              {/* обратная сторона — ответ */}
              <div className={`${faceClass} rotate-y-180 border-action/30 bg-selected/30`}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className={`${chipBaseClass} bg-action text-action-ink`}>ответ</span>
                  <span className={`${chipBaseClass} text-action ring-1 ring-action/30`}>
                    интервал {card.interval}
                  </span>
                </div>
                <p className="text-[1.375rem] font-bold tracking-[-0.02em]">{card.answer}</p>
                <ul className="mt-2 flex-1 list-disc space-y-1 pl-4 text-[0.8125rem] leading-relaxed text-muted marker:text-action/60">
                  {card.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
                <p className="mt-auto border-t border-action/15 pt-3 text-[0.6875rem] text-muted">
                  {card.source}
                </p>
              </div>
            </div>
          </div>

          <div
            className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-2"
            role="group"
            aria-label="Оценить ответ"
          >
            {ratings.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => rate(item.label)}
                className={`${ratingClass} ${ratingToneClass[item.tone]} ${
                  rating === item.label ? "border-action bg-selected text-action" : ""
                }`}
              >
                <b className="text-[0.8125rem] font-semibold">{item.label}</b>
                <span className="font-mono text-[0.6875rem] text-muted">{item.interval}</span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section
          aria-label="Итог повторения"
          className="animate-deck-done rounded-2xl border border-dashed border-line bg-paper px-5 py-11 text-center motion-reduce:animate-none"
        >
          <div className="mx-auto mb-3 grid size-11 place-items-center rounded-full bg-selected text-xl font-bold text-action">
            ✓
          </div>
          <h2 className="text-[1.0625rem] font-bold">Колода на сегодня закрыта</h2>
          <p className="mx-auto mt-1 mb-4 max-w-[19rem] text-[0.8125rem] leading-relaxed text-muted">
            Следующая сессия — завтра. Планировщик разложил карточки по интервалам, дальше можно не
            думать.
          </p>
          <button
            type="button"
            onClick={() => {
              setQueue(demoCards.map((_, index) => index));
              setFlipped(false);
            }}
          >
            Пройти заново
          </button>
        </section>
      )}
    </main>
  );
}