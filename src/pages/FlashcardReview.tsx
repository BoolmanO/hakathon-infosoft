import { useEffect, useRef, useState, type ReactElement } from "react";
import { ManualCardForm } from "@/components/ManualCardForm";
import { Markdown } from "@/components/Markdown";
import { useLearning } from "@/providers/learning";
import type { CardSource, Flashcard, ReviewRating } from "@/providers/types";

const ratings = { 1: "Снова", 2: "Трудно", 3: "Хорошо", 4: "Легко" } as const;
const sources: Record<CardSource, string> = {
  LESSON_THESIS: "Тезис урока",
  QUIZ_MISTAKE: "Ошибка в мини-тесте",
  EXAM_MISTAKE: "Ошибка в контрольной",
  MANUAL: "Своя карточка",
};

const dueDate = new Intl.DateTimeFormat("ru", { dateStyle: "medium", timeStyle: "short" });

function formatInterval(dueAt: string, now: Date) {
  const minutes = Math.max(1, Math.round((Date.parse(dueAt) - now.getTime()) / 60_000));
  return minutes < 60 ? `${minutes} мин`
    : minutes < 1440 ? `${Math.round(minutes / 60)} ч`
    : `${Math.round(minutes / 1440)} дн.`;
}

const faceClassName = "panel col-start-1 row-start-1 flex min-h-52 flex-col px-5 py-4 backface-hidden sm:px-6 sm:py-4";
const faceControlClassName =
  "control inline-flex items-center bg-fill group-hover:bg-fill-hover group-has-[:focus-visible]:underline group-has-[:focus-visible]:underline-offset-4";

export function FlashcardReviewPage({ queue }: { queue: Flashcard[] }): ReactElement {
  const learning = useLearning();
  const [revealedId, setRevealedId] = useState<string>();
  const [reviewed, setReviewed] = useState(0);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const sessionButton = useRef<HTMLButtonElement>(null);
  const completion = useRef<HTMLHeadingElement>(null);
  const focusAfterReview = useRef(false);
  const completed = reviewed;
  const total = completed + queue.length;
  const card = queue[0];
  const isDone = !card;
  const revealed = card !== undefined && card.id === revealedId;
  const now = new Date();
  const intervals = revealed ? learning.previewReview(card.id, now) : [];

  async function rate(rating: ReviewRating) {
    if (!card || !revealed || pending) return;
    setPending(true);
    try {
      const updated = await learning.reviewCard(card.id, rating);
      focusAfterReview.current = true;
      setRevealedId(undefined);
      setReviewed((count) => count + 1);
      setMessage(`Следующее повторение · ${dueDate.format(new Date(updated.schedule.dueAt))}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Не удалось сохранить оценку.");
    } finally {
      setPending(false);
    }
  }

  useEffect(() => {
    if (!focusAfterReview.current) return;
    (sessionButton.current ?? completion.current)?.focus();
    focusAfterReview.current = false;
  }, [completed]);

  useEffect(() => {
    if (!card) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== "Space" || event.repeat || event.defaultPrevented) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        if (target.isContentEditable || target.closest("a, button, input, textarea, select, summary")) return;
      }
      event.preventDefault();
      setRevealedId((value) => value === card.id ? undefined : card.id);
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [card]);

  return (
    <div className="space-y-3">
      <p className="mb-2 text-sm text-muted tabular-nums" role="status">
        {total === 0 ? "На сегодня карточек нет" : isDone ? `Повторено ${total} из ${total}` : `Осталось ${queue.length} из ${total}`}
      </p>
      {total > 0 && <div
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
      </div>}

      {card ? (
        <section aria-label="Текущая карточка">
          <div className="group relative">
            <div key={card.id} className="perspective-[1400px] motion-safe:animate-card-in">
              <div
                className={`grid transform-3d motion-safe:transition-transform motion-safe:duration-[var(--card-flip-duration)] motion-safe:ease-[cubic-bezier(0.3,0.8,0.3,1)] ${revealed ? "rotate-y-180" : ""}`}
              >
                <div className={faceClassName} aria-hidden={revealed}>
                  <p className="text-sm text-review capitalize">{sources[card.sourceType]}</p>
                  <div className="mt-3 font-semibold"><Markdown links={false}>{card.frontMd}</Markdown></div>
                  <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-3" aria-hidden="true">
                    <span className={faceControlClassName}>
                      Показать ответ
                    </span>
                    <kbd className="rounded border border-line px-1.5 py-0.5 text-xs text-muted">Пробел</kbd>
                  </div>
                </div>

                <div id="card-answer" className={`${faceClassName} rotate-y-180 bg-review-soft`} aria-hidden={!revealed}>
                  <p className="text-sm text-review">Ответ</p>
                  <div className="mt-2"><Markdown links={false}>{card.backMd}</Markdown></div>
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
              onClick={() => setRevealedId(revealed ? undefined : card.id)}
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
              {intervals.map(({ rating, dueAt }) => (
                <button
                  key={rating}
                  className="control flex flex-col items-start gap-0.5 active:bg-fill-hover motion-safe:transition-[background-color,translate] motion-safe:hover:-translate-y-px"
                  type="button"
                  disabled={pending}
                  onClick={() => { void rate(rating); }}
                >
                  <span>{ratings[rating]}</span>
                  <span className="text-xs text-muted tabular-nums">{formatInterval(dueAt, now)}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="panel motion-safe:animate-deck-done" aria-labelledby="completion-title">
          <h2 ref={completion} tabIndex={-1} id="completion-title" className="text-lg font-semibold">
            {completed ? "Все карточки на сегодня повторены" : "Нет карточек к повторению"}
          </h2>
        </section>
      )}
      <p className="text-sm text-muted empty:hidden" role="status">{message}</p>
      <ManualCardForm />
    </div>
  );
}
