import { useMemo, useState, type FormEvent, type ReactElement } from "react";
import Pencil from "lucide-react/icons/pencil";
import Plus from "lucide-react/icons/plus";
import Trash2 from "lucide-react/icons/trash-2";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Markdown } from "@/components/Markdown";
import { useLearning } from "@/providers/learning";
import { EASY_STREAK_TO_LEVEL_UP, clampLevel, clampStreak } from "@/providers/mock/scheduler";
import type { CardSource, Flashcard, LessonTopic } from "@/providers/types";

const sources: Record<CardSource, string> = {
  LESSON_THESIS: "Тезис урока",
  QUIZ_MISTAKE: "Ошибка в мини-тесте",
  EXAM_MISTAKE: "Ошибка в контрольной",
  MANUAL: "Своя карточка",
};

const dueFormat = new Intl.DateTimeFormat("ru", { dateStyle: "medium", timeStyle: "short" });

type Filter = "all" | "due" | "manual" | "generated";

const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "due", label: "К повторению" },
  { id: "generated", label: "От ИИ" },
  { id: "manual", label: "Мои" },
];

const MS_PER_DAY = 86_400_000;

/**
 * Номер календарного дня по локальному времени. Считаем именно календарные сутки,
 * а не разницу в миллисекундах: иначе срок через 12 часов даёт 0 суток и уезжает
 * в «Завтра», а переход на летнее время сдвигает границу дня.
 */
function localDayIndex(value: Date): number {
  return Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()) / MS_PER_DAY;
}

function dueLabel(card: Flashcard, now: Date): string {
  const due = Date.parse(card.schedule.dueAt);
  if (!Number.isFinite(due)) return "Дата не указана";
  if (due <= now.getTime()) return "Пора повторить";
  const diffDays = localDayIndex(new Date(due)) - localDayIndex(now);
  if (diffDays <= 0) return "Сегодня";
  if (diffDays === 1) return "Завтра";
  return `Через ${diffDays} дн.`;
}

/** Форма нужна и для новой карточки, и для правки существующей. */
function CardForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Pick<Flashcard, "frontMd" | "backMd">;
  submitLabel: string;
  onSubmit: (draft: { frontMd: string; backMd: string }) => Promise<void>;
  onCancel?: () => void;
}): ReactElement {
  const [frontMd, setFront] = useState(initial?.frontMd ?? "");
  const [backMd, setBack] = useState(initial?.backMd ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await onSubmit({ frontMd, backMd });
      if (!initial) {
        setFront("");
        setBack("");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : typeof caught === "string" ? caught : "Не удалось сохранить карточку.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="grid gap-2" onSubmit={submit}>
      <label className="grid gap-1 text-xs text-muted">
        Вопрос
        <textarea
          className="min-h-16 w-full min-w-0 resize-y rounded-md border border-control-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus-visible:border-primary focus-visible:outline-none"
          value={frontMd}
          onChange={(event) => setFront(event.target.value)}
          placeholder="Что нужно вспомнить?"
          rows={2}
        />
      </label>
      <label className="grid gap-1 text-xs text-muted">
        Ответ
        <textarea
          className="min-h-20 w-full min-w-0 resize-y rounded-md border border-control-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus-visible:border-primary focus-visible:outline-none"
          value={backMd}
          onChange={(event) => setBack(event.target.value)}
          placeholder="Правильный ответ"
          rows={3}
        />
      </label>
      {error && <p role="alert" className="text-xs text-tertiary">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{submitLabel}</Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
            Отмена
          </Button>
        )}
      </div>
    </form>
  );
}

export function AllReviews({ now, mistakeLesson }: { now: Date; mistakeLesson?: LessonTopic }): ReactElement {
  const learning = useLearning();
  const snapshot = learning.getSnapshot();
  const cards = useMemo(() => mistakeLesson
    ? snapshot.cards.filter(({ lessonId, sourceType }) => lessonId === mistakeLesson.id && sourceType === "QUIZ_MISTAKE")
    : snapshot.cards, [snapshot.cards, mistakeLesson]);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [pendingId, setPendingId] = useState<string>();
  const [message, setMessage] = useState("");
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});


  function toggleFlip(cardId: string) {
    setFlippedIds((prev) => ({ ...prev, [cardId]: !prev[cardId] }));
  }


  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return cards
      .filter((card) => {
        if (filter === "due") return Date.parse(card.schedule.dueAt) <= now.getTime();
        if (filter === "manual") return card.sourceType === "MANUAL";
        if (filter === "generated") return card.sourceType !== "MANUAL";
        return true;
      })
      .filter((card) => !needle
        || card.frontMd.toLowerCase().includes(needle)
        || card.backMd.toLowerCase().includes(needle))
      .sort((left, right) => left.schedule.dueAt.localeCompare(right.schedule.dueAt));
  }, [cards, filter, query, now]);

  const dueCount = cards.filter((card) => Date.parse(card.schedule.dueAt) <= now.getTime()).length;
  const manualCount = cards.filter((card) => card.sourceType === "MANUAL").length;

  async function remove(card: Flashcard) {
    if (pendingId) return;
    setPendingId(card.id);
    setMessage("");
    try {
      await learning.deleteCard(card.id);
      if (editingId === card.id) setEditingId(undefined);
      setMessage("Карточка удалена.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : typeof error === "string" ? error : "Не удалось удалить карточку.");
    } finally {
      setPendingId(undefined);
    }
  }

  return (
    <div className="space-y-4">
      {mistakeLesson && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold wrap-anywhere">{mistakeLesson.title}</h2>
          <a href={`#/lesson/${mistakeLesson.id}`} className="text-sm text-primary underline-offset-4 hover:underline">К уроку</a>
        </div>
      )}
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-muted tabular-nums">
        <p role="status">
          Всего {cards.length} · к повторению {dueCount}{!mistakeLesson && ` · своих ${manualCount}`}
        </p>
        {mistakeLesson ? dueCount > 0 && <Button asChild><a href={`#/review/${mistakeLesson.id}/mistakes`}>Повторить ошибки</a></Button>
          : <Button type="button" onClick={() => { setAdding((value) => !value); setEditingId(undefined); }}>
              <Plus aria-hidden="true" />
              {adding ? "Свернуть форму" : "Добавить карточку"}
            </Button>}
      </div>

      {adding && (
        <section className="panel p-4" aria-label="Новая карточка">
          <h2 className="mb-2 text-sm font-semibold">Новая карточка</h2>
          <CardForm
            submitLabel="Сохранить карточку"
            onCancel={() => setAdding(false)}
            onSubmit={async (draft) => {
              await learning.addCard(draft);
              setAdding(false);
              setMessage("Карточка сохранена.");
            }}
          />
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label="Фильтр карточек">
          {filters.filter(({ id }) => !mistakeLesson || id === "all" || id === "due").map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={`control px-2.5 py-1 text-xs ${filter === id ? "bg-primary-soft font-semibold text-primary" : "bg-fill"}`}
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <Input
          className="max-w-xs"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Поиск по вопросу и ответу"
          aria-label="Поиск по карточкам"
        />
      </div>

      <p className="text-sm text-muted empty:hidden" role="status">{message}</p>

      {visible.length === 0 ? (
        <section className="panel px-5 py-9 text-center text-sm text-muted">
          {cards.length === 0
            ? mistakeLesson ? "В этом уроке нет сохранённых ошибок мини-теста."
              : "Карточек пока нет. Добавьте свою или пройдите урок — карточки появятся автоматически."
            : "Под эти условия карточки не подошли."}
        </section>
      ) : (
        <ul className="space-y-2">
          {visible.map((card) => {
            const level = clampLevel(card.schedule.level);
            const streak = clampStreak(card.schedule.easyStreak);
            const isEditing = editingId === card.id;
            const busy = pendingId === card.id;

            const isFlipped = Boolean(flippedIds[card.id]);

            if (isEditing) {
              return (
                <li key={card.id} className="panel p-4">
                  <div className="space-y-3">
                    <h2 className="text-sm font-semibold">Правка карточки</h2>
                    <CardForm
                      initial={{ frontMd: card.frontMd, backMd: card.backMd }}
                      submitLabel="Сохранить изменения"
                      onCancel={() => setEditingId(undefined)}
                      onSubmit={async (draft) => {
                        await learning.updateCard(card.id, draft);
                        setEditingId(undefined);
                        setMessage("Изменения сохранены.");
                      }}
                    />
                  </div>
                </li>
              );
            }

            return (
              <li key={card.id} className="group relative perspective-[1000px]">
                <button
                  type="button"
                  className="review-flip pointer-events-none absolute inset-0"
                  aria-expanded={isFlipped}
                  aria-controls={`review-answer-${card.id}`}
                  aria-label={`${isFlipped ? "Показать вопрос" : "Показать ответ"}: ${card.frontMd}`}
                  onClick={() => toggleFlip(card.id)}
                />
                <div
                  onClick={() => toggleFlip(card.id)}
                  className={`relative grid cursor-pointer rounded-xl select-none transform-3d motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out ${
                    isFlipped ? "rotate-y-180" : ""
                  }`}
                >
                  {/* Лицевая сторона — Вопрос */}
                  <div
                    className="panel col-start-1 row-start-1 flex flex-col justify-between p-4 backface-hidden hover:border-primary/45 group-has-[.review-flip:focus-visible]:border-primary"
                    aria-hidden={isFlipped}
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-tertiary">{sources[card.sourceType]}</span>
                        <span className="text-muted">Нажмите, чтобы увидеть ответ</span>
                      </div>

                      <div className="mt-2 font-semibold">
                        <Markdown links={false}>{card.frontMd}</Markdown>
                      </div>
                    </div>

                    <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-2 text-xs text-muted">
                      <div className="flex gap-1">
                        <dt>Повторение:</dt>
                        <dd className="tabular-nums">
                          {dueFormat.format(new Date(card.schedule.dueAt))}
                          {" · "}
                          {dueLabel(card, now)}
                        </dd>
                      </div>
                      <div className="flex gap-1">
                        <dt>Ступень:</dt>
                        <dd className="tabular-nums">{level + 1}</dd>
                      </div>
                      <div className="flex items-center gap-1">
                        <dt>Стрик:</dt>
                        <dd
                          className="flex items-center gap-1 tabular-nums"
                          aria-label={`Серия «Легко»: ${streak} из ${EASY_STREAK_TO_LEVEL_UP}`}
                        >
                          {streak} из {EASY_STREAK_TO_LEVEL_UP}
                          {Array.from({ length: EASY_STREAK_TO_LEVEL_UP }, (_, index) => (
                            <span
                              key={index}
                              className={`size-1.5 rounded-full ${index < streak ? "bg-tertiary" : "bg-line"}`}
                            />
                          ))}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Оборотная сторона — Ответ и кнопки справа друг под другом */}
                  <div
                    id={`review-answer-${card.id}`}
                    className="panel col-start-1 row-start-1 flex flex-col justify-between border-tertiary-line bg-tertiary-soft p-4 rotate-y-180 backface-hidden group-has-[.review-flip:focus-visible]:border-primary"
                    aria-hidden={!isFlipped}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-(--space-12)">
                      <div className="min-w-0 flex-1 basis-36">
                        <p className="text-xs font-medium text-tertiary">Ответ</p>
                        <div className="mt-2 text-sm text-ink">
                          <Markdown links={false}>{card.backMd}</Markdown>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-(--space-6) sm:flex-col">
                        <button
                          type="button"
                          tabIndex={isFlipped ? undefined : -1}
                          className="control justify-start bg-surface px-2.5 py-1.5 text-xs text-ink"
                          onClick={(event) => {
                            event.stopPropagation();
                            setEditingId(card.id);
                            setAdding(false);
                          }}
                          aria-label={`Изменить карточку: ${card.frontMd}`}
                        >
                          <Pencil aria-hidden="true" className="size-3.5" />
                          Изменить
                        </button>
                        <button
                          type="button"
                          tabIndex={isFlipped ? undefined : -1}
                          className="control justify-start bg-surface px-2.5 py-1.5 text-xs text-tertiary"
                          disabled={busy}
                          onClick={(event) => {
                            event.stopPropagation();
                            void remove(card);
                          }}
                          aria-label={`Удалить карточку: ${card.frontMd}`}
                        >
                          <Trash2 aria-hidden="true" className="size-3.5" />
                          Удалить
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 border-t border-line pt-2 text-xs text-muted">
                      Нажмите на карточку, чтобы вернуться к вопросу
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
