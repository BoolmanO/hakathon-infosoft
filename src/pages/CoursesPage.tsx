import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactElement,
} from "react";
import Layers from "lucide-react/icons/layers";
import Plus from "lucide-react/icons/plus";
import { OwlMascot, type OwlPose } from "@/components/OwlMascot";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { clarifyCourse, planCourse, type CourseQuestion } from "@/lib/llm";
import {
  addCourse,
  getCourses,
  getSelectedCourseId,
  removeCourse,
  selectCourse,
  subscribeCourses,
  type AppCourse,
} from "@/providers/courses";

const CARD_POSES: OwlPose[] = ["reading", "thinking", "explains", "idle", "sleeping"];

function moduleLabel(count: number): string {
  if (count === 0) return "Без содержимого";
  const mod10 = count % 10;
  const mod100 = count % 100;
  const word = mod10 === 1 && mod100 !== 11 ? "модуль"
    : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? "модуля"
    : "модулей";
  return `${count} ${word}`;
}

function AddCourseForm({ onClose }: { onClose: () => void }): ReactElement {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [titleError, setTitleError] = useState("");
  const [descriptionError, setDescriptionError] = useState("");
  const titleRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  // Мастер: ввод → уточняющие вопросы ИИ в модальном окне → генерация курса.
  const [step, setStep] = useState<"input" | "clarify" | "planning">("input");
  const [questions, setQuestions] = useState<CourseQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const nextTitleError = title.trim() ? "" : "Заполните это поле.";
    const nextDescriptionError = description.trim() ? "" : "Заполните это поле.";
    setTitleError(nextTitleError);
    setDescriptionError(nextDescriptionError);

    // Оба поля пустые: показываем две отдельные подписи и не пишем общую строку.
    if (nextTitleError || nextDescriptionError) {
      if (nextTitleError) titleRef.current?.focus();
      else descriptionRef.current?.focus();
      return;
    }

    setBusy(true);
    setError("");
    try {
      const asked = await clarifyCourse(title, description);
      setQuestions(asked);
      setAnswers({});
      setStep("clarify");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось получить уточняющие вопросы.");
    } finally {
      setBusy(false);
    }
  }

  async function createWithPlan() {
    if (busy) return;
    setBusy(true);
    setError("");
    setStep("planning");
    try {
      const answered = questions.map(({ id, text }) => ({ question: text, answer: answers[id] ?? "" }));
      const plan = await planCourse(title, description, answered);
      const created = addCourse(title, description, plan);
      if (!created) {
        setError("Курс с таким названием уже есть.");
        setStep("input");
        return;
      }
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось собрать курс.");
      setStep("clarify");
    } finally {
      setBusy(false);
    }
  }

  function skipQuestions() {
    setStep("planning");
    void createWithPlan();
  }

  return (
    <>
      <form
        className={cn("panel w-full space-y-3 rounded-2xl text-left", step !== "input" && "opacity-60")}
        onSubmit={submit}
        aria-busy={busy}
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
      >
        <h3 className="text-base font-semibold">Новый курс</h3>
        <label className="block space-y-1">
          <span className="text-sm text-muted">Название курса (обязательно)</span>
          <input
            ref={titleRef}
            className="control w-full"
            value={title}
            disabled={busy}
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? "course-title-error" : undefined}
            onChange={(event) => {
              setTitle(event.target.value);
              setTitleError("");
            }}
            placeholder="Например, Основы статистики"
          />
          {titleError && (
            <span id="course-title-error" role="alert" className="block text-sm text-review">{titleError}</span>
          )}
        </label>
        <label className="block space-y-1">
          <span className="text-sm text-muted">Чему посвящён курс (обязательно)</span>
          <textarea
            ref={descriptionRef}
            className="control w-full min-h-20 resize-y"
            value={description}
            disabled={busy}
            aria-invalid={descriptionError ? true : undefined}
            aria-describedby={descriptionError ? "course-description-error" : undefined}
            onChange={(event) => {
              setDescription(event.target.value);
              setDescriptionError("");
            }}
            placeholder="Например, научиться считать производные степенных функций"
          />
          {descriptionError && (
            <span id="course-description-error" role="alert" className="block text-sm text-review">{descriptionError}</span>
          )}
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            {busy && step === "input" ? "Готовим вопросы…" : "Добавить"}
          </Button>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Отмена</Button>
        </div>
      </form>

      {step === "clarify" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="course-clarify-title"
            className="panel max-h-[85vh] w-full max-w-lg space-y-3 overflow-y-auto text-left"
          >
            <h3 id="course-clarify-title" className="text-base font-semibold">Уточним детали курса</h3>
            <p className="text-sm text-muted">
              ИИ задаст несколько вопросов по вашему описанию — это поможет точнее собрать модули и уроки.
            </p>
            {questions.map(({ id, text }, index) => (
              <label key={id} className="block space-y-1">
                <span className="text-sm font-medium">{index + 1}. {text}</span>
                <textarea
                  className="control w-full min-h-16 resize-y"
                  value={answers[id] ?? ""}
                  onChange={(event) => setAnswers((prev) => ({ ...prev, [id]: event.target.value }))}
                  placeholder="Ваш ответ"
                />
              </label>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => { void createWithPlan(); }}>Создать курс</Button>
              <Button type="button" variant="outline" onClick={skipQuestions}>Пропустить вопросы</Button>
              <Button type="button" variant="outline" onClick={() => setStep("input")}>Назад</Button>
            </div>
          </div>
        </div>
      )}

      {step === "planning" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4">
          <div role="status" className="panel w-full max-w-sm space-y-2 text-center">
            <p className="text-base font-semibold">Собираем курс…</p>
            <p className="text-sm text-muted">Провайдер готовит модули и уроки по вашим ответам.</p>
          </div>
        </div>
      )}

      {error && <p role="alert" className="text-sm text-review">{error}</p>}
    </>
  );
}

function DeleteCourseDialog({
  course,
  onCancel,
  onConfirm,
}: {
  course: AppCourse;
  onCancel: () => void;
  onConfirm: () => void;
}): ReactElement {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  // Фокус уходит на безопасную кнопку «Отмена», а Escape закрывает окно.
  useEffect(() => {
    cancelRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-course-title"
        aria-describedby="delete-course-description"
        className="w-full max-w-sm space-y-4 rounded-xl border border-line bg-surface p-5 shadow-lg"
      >
        <div className="space-y-1">
          <h2 id="delete-course-title" className="text-lg font-semibold">
            Удалить курс?
          </h2>
          <p id="delete-course-description" className="text-sm text-muted">
            Курс «{course.title}» будет удалён из списка. Это действие нельзя отменить.
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button ref={cancelRef} type="button" variant="outline" onClick={onCancel}>
            Отмена
          </Button>
          <Button
            type="button"
            className="border-review bg-review text-primary-foreground hover:border-review hover:bg-review"
            onClick={onConfirm}
          >
            Удалить
          </Button>
        </div>
      </div>
    </div>
  );
}

export function CoursesPage(): ReactElement {
  const courses = useSyncExternalStore(subscribeCourses, getCourses);
  const selectedId = useSyncExternalStore(subscribeCourses, getSelectedCourseId);
  const [formOpen, setFormOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<AppCourse | null>(null);

  function closeForm() {
    setFormOpen(false);
  }

  function choose(course: AppCourse) {
    selectCourse(course.id);
    // Содержимое модулей пока есть только у встроенного курса.
    if (course.moduleCount > 0) window.location.hash = "#/roadmap";
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-6 text-center">
      <div className="flex flex-col items-center gap-2">
        <OwlMascot pose="reading" className="h-36 w-auto drop-shadow-sm" />
        <div className="space-y-2">
          <h2 className="page-title">Курсы</h2>
          <p className="text-sm text-muted">
            {courses.length === 0
              ? "Пока нет ни одного курса. Добавьте первый."
              : "Выберите курс, чтобы продолжить обучение, или добавьте новый."}
          </p>
        </div>
      </div>

      {courses.length > 0 && (
        <ul className="w-full space-y-3 text-left">
          {courses.map((course, index) => {
            const active = course.id === selectedId;
            const pose = CARD_POSES[index % CARD_POSES.length];
            return (
              <li
                key={course.id}
                className={cn(
                  "panel flex items-start gap-3 rounded-2xl p-4",
                  active && "border-primary-line bg-primary-soft",
                )}
              >
                <OwlMascot
                  pose={pose}
                  className="h-16 w-16 shrink-0 self-center object-contain"
                />
                <button
                  type="button"
                  aria-pressed={active}
                  className="min-w-0 flex-1 cursor-pointer text-left"
                  onClick={() => choose(course)}
                >
                  <span className="flex flex-wrap items-center gap-2 font-semibold">
                    {course.title}
                    {active && (
                      <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                        Выбран
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block text-sm text-muted">
                    {course.description || "Без описания"}
                  </span>
                  <span className="mt-1 block text-xs text-library">
                    {moduleLabel(course.moduleCount)}
                  </span>
                </button>
                {!course.builtin && (
                  <button
                    type="button"
                    className="shrink-0 cursor-pointer text-xs text-muted underline underline-offset-4 hover:text-ink"
                    aria-label={`Удалить курс «${course.title}»`}
                    onClick={() => setPendingDelete(course)}
                  >
                    Удалить
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {formOpen ? (
        <AddCourseForm onClose={closeForm} />
      ) : (
        <Button
          type="button"
          variant="outline"
          className="w-full rounded-2xl border-dashed py-4 text-base"
          onClick={() => setFormOpen(true)}
        >
          <Plus aria-hidden="true" />
          Добавить курс
        </Button>
      )}

      <p className="flex items-center gap-2 text-xs text-muted">
        <Layers aria-hidden="true" className="size-3.5" />
        Уроки и прогресс пока есть только у встроенного курса.
      </p>

      {pendingDelete && (
        <DeleteCourseDialog
          course={pendingDelete}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            removeCourse(pendingDelete.id);
            setPendingDelete(null);
          }}
        />
      )}
    </div>
  );
}
