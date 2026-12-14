import { Button } from "@/components/ui/button";
import Timer from "lucide-react/icons/timer";
import { useContext, useEffect, useRef, useMemo, useState, type ReactElement } from "react";
import { ManualCardForm } from "@/components/ManualCardForm";
import { Markdown } from "@/components/Markdown";
import { LearningContext, type Learning } from "@/providers/learning";
import { QUICK_REVIEW_LIMIT } from "@/providers/today";
import { LEVEL_INTERVALS, EASY_STREAK_TO_LEVEL_UP, clampLevel, clampStreak } from "@/providers/mock/scheduler";
import type { CardSource, Flashcard, LessonTopic, ReviewRating, RoadmapModule } from "@/providers/types";

const ratings = { 1: "Снова", 2: "Трудно", 3: "Хорошо", 4: "Легко" } as const;
const ratingStyles = {
  1: "bg-error-soft text-error",
  2: "bg-alarm-soft text-alarm",
  3: "bg-primary-soft text-primary",
  4: "bg-great-soft text-great",
} as const;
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

const faceClassName = "panel col-start-1 row-start-1 review-face flex min-h-52 flex-col backface-hidden";
const faceControlClassName =
  "control inline-flex items-center bg-fill group-hover:bg-fill-hover group-has-[:focus-visible]:underline group-has-[:focus-visible]:underline-offset-4";

type ReviewScope = {
  preview: Learning["previewReview"];
  rate: Learning["reviewCard"];
  roadmap: (card: Flashcard) => RoadmapModule[];
  courseTitle: (card: Flashcard) => string;
  openLesson: (card: Flashcard) => void;
  close: () => void;
};

export function FlashcardReviewPage({ queue: dueCards, lesson, mistakesOnly = false, quick = false, demo = false, scope }: {
  queue: Flashcard[];
  lesson?: LessonTopic;
  mistakesOnly?: boolean;
  quick?: boolean;
  demo?: boolean;
  scope?: ReviewScope;
}): ReactElement {
  const learning = useContext(LearningContext);
  const previewReview = scope?.preview ?? learning?.previewReview;
  const reviewCard = scope?.rate ?? learning?.reviewCard;
  if (!previewReview || !reviewCard) throw new Error("Хранилище обучения не подключено.");
  const reviewSurface = useRef<HTMLElement>(null);
  const [quickIds] = useState(() => new Set(quick ? dueCards.slice(0, QUICK_REVIEW_LIMIT).map(({ id }) => id) : []));
  const [finishedQuickIds, setFinishedQuickIds] = useState(() => new Set<string>());
  const queue = quick ? dueCards.filter(({ id }) => quickIds.has(id) && !finishedQuickIds.has(id)) : dueCards;
  const [revealedId, setRevealedId] = useState<string>();
  const [reviewed, setReviewed] = useState(0);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  // После оценки карточка не исчезает сразу: пауза показывает назначенный интервал и доигрывает стрик.
  const [lastOutcome, setLastOutcome] = useState<{ card: Flashcard; rating: ReviewRating; dueAt: string } | null>(null);
  const [streakPulse, setStreakPulse] = useState(0);
  const sessionButton = useRef<HTMLButtonElement>(null);
  const continueButton = useRef<HTMLButtonElement>(null);
  const completion = useRef<HTMLHeadingElement>(null);
  const focusAfterReview = useRef(false);
  const completed = reviewed;
  const total = completed + queue.length;
  const card = lastOutcome?.card ?? queue[0];
  const revealed = card !== undefined && card.id === revealedId;
  const now = useMemo(() => new Date(), [reviewed, revealed, card?.id]);
  const intervals = revealed && !lastOutcome ? previewReview(card.id, now) : [];

  // В старом хранилище карточки могут лежать без полей лестницы — считаем их началом.
  const cardLevel = clampLevel(card?.schedule.level);
  const cardStreak = clampStreak(card?.schedule.easyStreak);
  // Во время паузы кружок стрика закрашивается с учётом только что поставленной оценки.
  const pendingFilled = lastOutcome === null
    ? cardStreak
    : lastOutcome.rating === 4
      ? Math.min(cardStreak + 1, EASY_STREAK_TO_LEVEL_UP)
      : 0;

  // Карточка помечается модулем, чтобы было видно, откуда она пришла.
  const moduleTitle = useMemo(() => {
    if (!card) return null;
    const modules = scope?.roadmap(card) ?? learning?.getRoadmap() ?? [];
    const byCard = modules.find(({ id }) => id === card.moduleId);
    if (byCard) return { order: byCard.order, title: byCard.title };
    const byLesson = modules.find(({ lessons }) => lessons.some(({ id }) => id === card.lessonId));
    return byLesson ? { order: byLesson.order, title: byLesson.title } : null;
  }, [card, learning, scope]);

  async function rate(rating: ReviewRating) {
    if (!card || !revealed || pending || lastOutcome) return;
    const dueAt = intervals.find((item) => item.rating === rating)?.dueAt ?? card.schedule.dueAt;
    setLastOutcome({ card, rating, dueAt });
    setPending(true);
    setMessage("");
    try {
      const updated = await reviewCard!(card.id, rating);
      setLastOutcome({ card, rating, dueAt: updated.schedule.dueAt });
      setReviewed((count) => count + 1);
      if (quick) setFinishedQuickIds((ids) => new Set(ids).add(card.id));
      if (rating === 4) setStreakPulse((value) => value + 1);
    } catch (error) {
      setLastOutcome(null);
      setMessage(error instanceof Error ? error.message : typeof error === "string" ? error : "Не удалось сохранить оценку.");
    } finally {
      setPending(false);
    }
  }

  function continueAfterReview() {
    focusAfterReview.current = true;
    setRevealedId(undefined);
    setLastOutcome(null);
  }

  useEffect(() => {
    if (pending) return;
    if (lastOutcome) {
      continueButton.current?.focus();
    } else if (focusAfterReview.current) {
      (sessionButton.current ?? completion.current)?.focus();
      focusAfterReview.current = false;
    }
  }, [lastOutcome, pending]);

  useEffect(() => {
    if (!card) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat || event.defaultPrevented || pending) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target;
      if (!(target instanceof HTMLElement) || !reviewSurface.current?.contains(target)
        || target.isContentEditable || target.closest("input, textarea, select, [role=dialog]")) return;

      if (event.code === "Space") {
        if (target instanceof HTMLElement && target.closest("a, button, summary")) return;
        event.preventDefault();
        setRevealedId((value) => value === card.id ? undefined : card.id);
      } else if (revealed && /^[1-4]$/.test(event.key)) {
        event.preventDefault();
        void rate(Number(event.key) as ReviewRating);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });
  return (
    <div className="space-y-(--space-12)">
      {lesson && !demo && (
        <div className="flex flex-wrap items-center justify-between gap-(--space-6) text-sm">
          <h2 className="font-semibold wrap-anywhere">{lesson.title}</h2>
          {mistakesOnly
            ? <a href={`#/all-reviews/${lesson.id}/mistakes`} className="text-primary underline-offset-4 hover:underline">Карточки ошибок</a>
            : <a href="#/review" className="text-primary underline-offset-4 hover:underline">Все карточки курса</a>}
        </div>
      )}
      {scope && (
        <div className="flex flex-wrap items-center justify-between gap-(--space-6)">
          <p className="text-sm text-muted wrap-anywhere">
            {card ? `Курс: ${scope.courseTitle(card)}` : "Все мои курсы"}
          </p>
          <Button type="button" variant="outline" disabled={pending} onClick={scope.close}>На сегодня</Button>
        </div>
      )}
      {!lesson && !demo && !scope && (quick || dueCards.length > 0) && (
        <div className="study-session-heading flex flex-wrap items-center justify-between gap-(--space-12)">
          <div className="space-y-(--space-3)">
            <p className="study-eyebrow"><Timer aria-hidden="true" />{quick ? "Короткая сессия" : "На сегодня"}</p>
            <p className="text-sm text-muted">{quick ? "До 5 карточек, срок которых уже наступил." : "Если времени мало, начни с пяти карточек."}</p>
          </div>
          <a className="study-inline-link text-tertiary" href={quick ? "#/review" : "#/review//quick"}>
            {quick ? "К полной очереди" : "Быстрые 5"}
          </a>
        </div>
      )}
      <div className="mb-(--space-6) flex items-center justify-between gap-(--space-6) text-sm text-muted tabular-nums">
        <p role="status">
          {total === 0 ? "На сегодня карточек нет" : queue.length === 0 ? `Повторено ${total} из ${total}` : `Осталось ${queue.length} из ${total}`}
        </p>
        {total > 0 && <span>{Math.round((completed / total) * 100)}%</span>}
      </div>
      {total > 0 && <div
        className="mb-(--space-12) h-1 overflow-hidden rounded-4 bg-line"
        role="progressbar"
        aria-label="Прогресс повторения"
        aria-valuenow={completed}
        aria-valuemax={total}
      >
        <div
          className="h-full rounded-4 bg-tertiary motion-safe:transition-[width] motion-safe:duration-500 motion-safe:ease-out"
          style={{ width: `${(completed / total) * 100}%` }}
        />
      </div>}


      {card ? (
        <section ref={reviewSurface} aria-label="Текущая карточка">
          <div className="group relative">
            <div key={card.id} className="perspective-[1400px] motion-safe:animate-card-in">
              <div
                className={`grid transform-3d motion-safe:transition-transform motion-safe:duration-[var(--card-flip-duration)] motion-safe:ease-[cubic-bezier(0.3,0.8,0.3,1)] ${revealed ? "rotate-y-180" : ""}`}
              >
                <div className={faceClassName} aria-hidden={revealed}>
                  <p className="text-sm text-tertiary capitalize">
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
                    </span>
                    <span
                      className="flex items-center gap-1"
                      aria-label={`Серия «Легко»: ${pendingFilled} из ${EASY_STREAK_TO_LEVEL_UP}`}
                    >
                      {Array.from({ length: EASY_STREAK_TO_LEVEL_UP }, (_, index) => {
                        const filled = index < pendingFilled;
                        // Кружок, заполненный прямо сейчас, коротко подсвечивается.
                        const justFilled = filled && index === pendingFilled - 1 && lastOutcome !== null;
                        return (
                          <span
                            key={`back-${index}-${justFilled ? streakPulse : 0}`}
                            className={`size-2.5 rounded-full border motion-safe:transition-colors motion-safe:duration-200 ${
                              filled
                                ? "border-tertiary bg-tertiary"
                                : "border-muted/50 bg-transparent"
                            } ${justFilled ? "motion-safe:animate-streak-pop" : ""}`}
                          />
                        );
                      })}
                    </span>
                  </div>
                  <div className="mt-3 font-semibold"><Markdown links={false}>{card.frontMd}</Markdown></div>
                  <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-3" aria-hidden="true">
                    <span className={faceControlClassName}>
                      Показать ответ
                    </span>
                    <kbd className="rounded-4 border border-line px-(--space-6) py-(--space-3) text-xs text-muted">Пробел</kbd>
                  </div>
                </div>

                <div id="card-answer" className={`${faceClassName} rotate-y-180 bg-tertiary-soft`} aria-hidden={!revealed}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-tertiary">Ответ</p>
                    <div className="flex items-center gap-2 text-xs text-muted">
                      <span className="tabular-nums">
                        Ступень {cardLevel + 1}/{LEVEL_INTERVALS.length}
                      </span>
                      <span
                        className="flex items-center gap-1.5"
                        aria-label={`Серия «Легко»: ${pendingFilled} из ${EASY_STREAK_TO_LEVEL_UP}`}
                      >
                        {Array.from({ length: EASY_STREAK_TO_LEVEL_UP }, (_, index) => {
                          const filled = index < pendingFilled;
                          const justFilled = filled && index === pendingFilled - 1 && lastOutcome?.rating === 4;
                          return (
                            <span
                              key={`back-${index}-${justFilled ? streakPulse : 0}`}
                              className={`size-2.5 rounded-full border motion-safe:transition-colors motion-safe:duration-200 ${
                                filled
                                  ? "border-tertiary bg-tertiary"
                                  : "border-muted/50 bg-transparent"
                              } ${justFilled ? "motion-safe:animate-streak-pop" : ""}`}
                            />
                          );
                        })}
                      </span>
                    </div>
                  </div>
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
              className="absolute inset-0 cursor-pointer rounded-16"
              type="button"
              disabled={pending || lastOutcome !== null}
              aria-expanded={revealed}
              aria-controls="card-answer"
              aria-keyshortcuts="Space"
              onClick={() => setRevealedId(revealed ? undefined : card.id)}
            >
              <span className="sr-only">{revealed ? "Показать вопрос" : "Показать ответ"}</span>
            </button>
          </div>

          {card.lessonId && (scope
            ? <button type="button" disabled={pending} className="lesson-text-action mt-(--space-6)" onClick={() => scope.openLesson(card)}>К уроку</button>
            : <a href={demo ? "#/demo" : `#/lesson/${card.lessonId}`} className="mt-(--space-6) inline-block text-sm text-primary underline-offset-4 hover:underline">К уроку</a>
          )}
          {revealed && !lastOutcome && (
            <div
              className="mt-(--space-12) grid grid-cols-2 gap-(--space-6) motion-safe:animate-ratings-in sm:grid-cols-4"
              role="group"
              aria-label="Оцените ответ"
            >
              {intervals.map(({ rating, dueAt }) => (
                <button
                  key={rating}
                  className={`control flex flex-col items-start gap-(--space-3) active:bg-fill-hover motion-safe:transition-[background-color,translate] motion-safe:hover:-translate-y-px ${ratingStyles[rating]}`}
                  type="button"
                  aria-keyshortcuts={String(rating)}
                  disabled={pending}
                  onClick={() => { void rate(rating); }}
                >
                  <span>{ratings[rating]}</span>
                  <span className="text-xs text-muted tabular-nums">{formatInterval(dueAt, now)}</span>
                </button>
              ))}
            </div>
          )}

          {lastOutcome && (
            <div
              className="mt-(--space-12) flex flex-wrap items-center justify-between gap-(--space-6) rounded-8 border border-tertiary-line bg-tertiary-soft p-(--space-12) text-sm text-tertiary motion-safe:animate-ratings-in"
              role="status"
            >
              <p>
                {ratings[lastOutcome.rating]} · следующее повторение{" "}
                <span className="font-semibold">{dueDate.format(new Date(lastOutcome.dueAt))}</span>
              </p>
              <button
                type="button"
                ref={continueButton}
                disabled={pending}
                onClick={continueAfterReview}
                className="control bg-surface text-tertiary hover:bg-fill"
              >
                Продолжить
              </button>
            </div>
          )}

        </section>
      ) : (
        <section className="panel motion-safe:animate-deck-done" aria-labelledby="completion-title">
          <h2 ref={completion} tabIndex={-1} id="completion-title" className="text-lg font-semibold">
            {quick && completed ? "Короткая сессия завершена" : completed ? "Сейчас повторять нечего" : "Нет карточек к повторению"}
          </h2>
          {quick && completed > 0 && <p className="mt-(--space-6) text-sm text-muted">
            {scope ? "Вернись на экран «На сегодня», чтобы увидеть оставшуюся очередь." : "Остальные карточки остались в полной очереди."}
          </p>}
          {!completed && (
            <p className="mt-(--space-6) text-sm text-muted">
              Следующие карточки появятся по расписанию
            </p>
          )}
        </section>
      )}
      <p className="text-sm text-error empty:hidden" role="status">{message}</p>
      {!mistakesOnly && !quick && !demo && <ManualCardForm lessonId={lesson?.id} />}
    </div>
  );
}
