import { useEffect, useRef, useMemo, useState, type ReactElement } from "react";
import { ManualCardForm } from "@/components/ManualCardForm";
import { Markdown } from "@/components/Markdown";
import { useLearning } from "@/providers/learning";
import { LEVEL_INTERVALS, EASY_STREAK_TO_LEVEL_UP, clampLevel, clampStreak } from "@/providers/mock/scheduler";
import type { CardSource, Flashcard, LessonTopic, ReviewRating } from "@/providers/types";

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

/** Интервал ступени по-русски: 1 день, 4 дня, 4 месяца, 1 год. */
function formatLevelInterval(level: number) {
  const days = LEVEL_INTERVALS[Math.min(Math.max(level, 0), LEVEL_INTERVALS.length - 1)];
  if (days >= 365 && days % 365 === 0) {
    const years = days / 365;
    return years === 1 ? "1 год" : years < 5 ? `${years} года` : `${years} лет`;
  }
  if (days >= 30) return days < 60 ? "1 месяц" : `${Math.round(days / 30)} мес.`;
  if (days === 1) return "1 день";
  if (days < 5) return `${days} дня`;
  return `${days} дней`;
}

const faceClassName = "panel col-start-1 row-start-1 flex min-h-52 flex-col px-5 py-4 backface-hidden sm:px-6 sm:py-4";
const faceControlClassName =
  "control inline-flex items-center bg-fill group-hover:bg-fill-hover group-has-[:focus-visible]:underline group-has-[:focus-visible]:underline-offset-4";

export function FlashcardReviewPage({ queue, lesson }: { queue: Flashcard[]; lesson?: LessonTopic }): ReactElement {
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
  const now = useMemo(() => new Date(), [reviewed, revealed, card?.id]);
  const intervals = revealed ? learning.previewReview(card.id, now) : [];

  // В старом хранилище карточки могут лежать без полей лестницы — считаем их началом.
  const cardLevel = clampLevel(card?.schedule.level);
  const cardStreak = clampStreak(card?.schedule.easyStreak);

  // Карточка помечается модулем, чтобы было видно, откуда она пришла.
  const moduleTitle = useMemo(() => {
    if (!card) return null;
    const modules = learning.getRoadmap();
    const byCard = modules.find(({ id }) => id === card.moduleId);
    if (byCard) return { order: byCard.order, title: byCard.title };
    const byLesson = modules.find(({ lessons }) => lessons.some(({ id }) => id === card.lessonId));
    return byLesson ? { order: byLesson.order, title: byLesson.title } : null;
  }, [card, learning]);

  async function rate(rating: ReviewRating) {
    if (!card || !revealed || pending) return;
    setPending(true);
    try {
      const updated = await learning.reviewCard(card.id, rating);
      focusAfterReview.current = true;
      setRevealedId(undefined);
      setReviewed((count) => count + 1);

      const cards = learning.getSnapshot().cards.filter(({ lessonId }) => !lesson || lessonId === lesson.id);
      const nearestDue = cards.reduce((minDate, item) => {
        const currentDue = new Date(item.schedule.dueAt);
        return currentDue.getTime() < minDate.getTime() ? currentDue : minDate;
      }, new Date(updated.schedule.dueAt));

      setMessage(`Ближайшее повторение · ${dueDate.format(nearestDue)}`);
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
      {lesson && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <h2 className="font-semibold wrap-anywhere">{lesson.title}</h2>
          <a href="#/review" className="text-primary underline-offset-4 hover:underline">Все карточки курса</a>
        </div>
      )}
      <div className="mb-2 flex items-center justify-between gap-2 text-sm text-muted tabular-nums">
        <p role="status">
          {total === 0 ? " " : isDone ? `Повторено ${total} из ${total}` : `Осталось ${queue.length} из ${total}`}
        </p>
        {total > 0 && <span>{Math.round((completed / total) * 100)}%</span>}
      </div>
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
                  <p className="text-sm text-review capitalize">
                    {sources[card.sourceType]}
                    {moduleTitle && (
                      <span className="text-muted normal-case">
                        {" · "}Модуль {moduleTitle.order}: {moduleTitle.title}
                      </span>
                    )}
                  </p>
                  {/* Лестница интервалов: 3 «Легко» подряд поднимают карточку на ступень выше. */}
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    <span className="tabular-nums">
                      Ступень {cardLevel + 1} из {LEVEL_INTERVALS.length}
                      {" · "}
                      {formatLevelInterval(cardLevel)}
                    </span>
                    <span className="flex items-center gap-1" aria-label={`Серия «Легко»: ${cardStreak} из ${EASY_STREAK_TO_LEVEL_UP}`}>
                      {Array.from({ length: EASY_STREAK_TO_LEVEL_UP }, (_, index) => (
                        <span
                          key={index}
                          className={`size-1.5 rounded-full ${index < cardStreak ? "bg-review" : "bg-line"}`}
                        />
                      ))}
                    </span>
                  </div>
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

          {card.lessonId && (
            <a href={`#/lesson/${card.lessonId}`} className="mt-2 inline-block text-sm text-primary underline-offset-4 hover:underline">К уроку</a>
          )}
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
            {completed ? "Сейчас повторять нечего" : "Нет карточек к повторению"}
          </h2>
          <p className="mt-2 text-sm text-muted">
            {(() => {
              const all = learning.getSnapshot().cards.filter(
                ({ lessonId }) => !lesson || lessonId === lesson.id,
              );
              const nearest = all
                .map((item) => new Date(item.schedule.dueAt))
                .filter((d) => !Number.isNaN(d.getTime()))
                .sort((a, b) => a.getTime() - b.getTime())
                .at(0);
              return nearest
                ? `Ближайшее повторение · ${dueDate.format(nearest)}`
                : "Следующие карточки появятся по расписанию";
            })()}
          </p>
        </section>
      )}
      <ManualCardForm lessonId={lesson?.id} />
    </div>
  );
}
