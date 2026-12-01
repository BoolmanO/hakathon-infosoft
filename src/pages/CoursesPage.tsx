import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactElement,
} from "react";
import Plus from "lucide-react/icons/plus";
import { isTauri } from "@tauri-apps/api/core";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { clarifyCourse, planCourse, type CourseQuestion } from "@/lib/llm";
import { readCourseBook, saveCourseBooks, type CourseBook } from "@/lib/rag-runtime";
import { collectPlanningSources } from "@/services/rag/planningSources";
import { openPlannedLearning } from "@/providers/learning";
import {
  addCourse,
  getCourses,
  getSelectedCourseId,
  removeCourse,
  selectCourse,
  subscribeCourses,
  type AppCourse,
} from "@/providers/courses";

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
  const [files, setFiles] = useState<File[]>([]);
  const [planningStatus, setPlanningStatus] = useState("");
  const [titleError, setTitleError] = useState("");
  const [descriptionError, setDescriptionError] = useState("");
  const titleRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const firstAnswerRef = useRef<HTMLTextAreaElement>(null);

  // Мастер: ввод → уточняющие вопросы ИИ в модальном окне → генерация курса.
  const [step, setStep] = useState<"input" | "clarify" | "planning">("input");
  const [questions, setQuestions] = useState<CourseQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const busy = asking || step === "planning";

  useEffect(() => {
    if (step === "input") titleRef.current?.focus();
    if (step === "clarify") firstAnswerRef.current?.focus();
  }, [step]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || step !== "input") return;
    if (files.length) {
      await createWithPlan([]);
      return;
    }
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

    setAsking(true);
    setError("");
    let asked: CourseQuestion[];
    try {
      asked = await clarifyCourse(title, description);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось получить уточняющие вопросы.");
      return;
    } finally {
      setAsking(false);
    }

    setQuestions(asked);
    setAnswers({});
    if (asked.length === 0) {
      await createWithPlan(asked);
    } else {
      setStep("clarify");
    }
  }

  async function createWithPlan(asked: CourseQuestion[]) {
    setError("");
    setPlanningStatus("ИИ подбирает модули и темы уроков.");
    setStep("planning");
    try {
      const books: CourseBook[] = [];
      for (const [index, file] of files.entries()) {
        setPlanningStatus(`Читаем учебник ${index + 1} из ${files.length}.`);
        books.push(await readCourseBook(file));
      }
      const courseTitle = title.trim() || files[0]?.name.replace(/\.[^.]+$/, "") || "Курс по учебникам";
      const courseDescription = description.trim() || "Составь учебный курс на основе приложенных учебников.";
      const answered = asked.map(({ id, text }) => ({ question: text, answer: answers[id] ?? "" }));
      setPlanningStatus("ИИ подбирает модули и темы уроков.");
      const plan = await planCourse(courseTitle, courseDescription, answered, collectPlanningSources(books));
      const created = await addCourse(
        title.trim() || plan.title,
        description.trim() || plan.summary,
        plan,
        books.length ? async (course) => {
          setPlanningStatus("Сохраняем учебники для поиска по урокам.");
          await openPlannedLearning(course, plan);
          await saveCourseBooks(course.id, books);
        } : undefined,
      );
      if (!created) {
        setError("Курс с таким названием уже есть.");
        setStep("input");
        return;
      }
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось собрать курс.");
      setStep(asked.length ? "clarify" : "input");
    }
  }

  function backToInput() {
    setError("");
    setStep("input");
  }

  return (
    <>
      <form
        className={cn("panel w-full space-y-3 rounded-2xl text-left", step !== "input" && "opacity-60")}
        onSubmit={submit}
        aria-busy={busy}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !busy) onClose();
        }}
      >
        <h3 className="text-base font-semibold">Новый курс</h3>
        {isTauri() && (
          <div className="space-y-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => fileInput.current?.click()}>
              Выбрать учебники
            </Button>
            <input ref={fileInput} type="file" accept=".pdf,.md,.txt" multiple hidden disabled={busy}
              onChange={(event) => {
                const selected = Array.from(event.currentTarget.files ?? []);
                event.currentTarget.value = "";
                if (!selected.length) return;
                setError("");
                setTitleError("");
                setDescriptionError("");
                const unique = new Map(files.map((file) => [file.name, file]));
                for (const file of selected) unique.set(file.name, file);
                setFiles([...unique.values()]);
              }} />
            {files.length ? (
              <>
                <p className="text-sm text-muted">ИИ составит один курс по выдержкам из выбранных учебников.</p>
                <ul aria-label="Учебники для курса" className="max-h-32 space-y-1 overflow-y-auto">
                  {files.map((file) => (
                    <li key={file.name} className="flex flex-wrap items-center justify-between gap-1">
                      <span className="min-w-0 wrap-anywhere text-sm">{file.name}</span>
                      <Button type="button" variant="outline" disabled={busy} aria-label={`Убрать ${file.name}`}
                        onClick={() => setFiles((previous) => previous.filter(({ name }) => name !== file.name))}>
                        Убрать
                      </Button>
                    </li>
                  ))}
                </ul>
              </>
            ) : <p className="text-sm text-muted">PDF, Markdown или текстовые файлы.</p>}
          </div>
        )}
        <label className="block space-y-1">
          <span className="text-sm text-muted">Название курса ({files.length ? "необязательно" : "обязательно"})</span>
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
          <span className="text-sm text-muted">Чему посвящён курс ({files.length ? "необязательно" : "обязательно"})</span>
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
            {busy && step === "input" ? "Готовим вопросы…" : files.length ? "Создать курс по учебникам" : "Добавить"}
          </Button>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Отмена</Button>
        </div>
        {step === "input" && error && <p role="alert" className="wrap-break-word text-sm text-review">{error}</p>}
      </form>

      {step === "clarify" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="course-clarify-title"
            className="panel max-h-[85vh] w-full max-w-lg space-y-3 overflow-y-auto text-left"
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                backToInput();
              }
              if (event.key !== "Tab") return;
              const buttons = event.currentTarget.querySelectorAll("button");
              const first = firstAnswerRef.current;
              const last = buttons[buttons.length - 1];
              if (event.target !== (event.shiftKey ? first : last)) return;
              event.preventDefault();
              (event.shiftKey ? last : first)?.focus();
            }}
          >
            <h3 id="course-clarify-title" className="text-base font-semibold">Уточним детали курса</h3>
            <p className="text-sm text-muted">
              Ответы помогут точнее подобрать модули и темы уроков.
            </p>
            {questions.map(({ id, text }, index) => (
              <label key={id} className="block space-y-1">
                <span className="text-sm font-medium">{index + 1}. {text}</span>
                <textarea
                  ref={index === 0 ? firstAnswerRef : undefined}
                  className="control w-full min-h-16 resize-y"
                  value={answers[id] ?? ""}
                  onChange={(event) => setAnswers((prev) => ({ ...prev, [id]: event.target.value }))}
                  placeholder="Ваш ответ"
                />
              </label>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => { void createWithPlan(questions); }}>Создать курс</Button>
              <Button type="button" variant="outline" onClick={() => { void createWithPlan(questions); }}>Пропустить вопросы</Button>
              <Button type="button" variant="outline" onClick={backToInput}>Назад</Button>
            </div>
            {error && <p role="alert" className="wrap-break-word text-sm text-review">{error}</p>}
          </div>
        </div>
      )}

      {step === "planning" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4">
          <div role="status" className="panel w-full max-w-sm space-y-2 text-center">
            <p className="text-base font-semibold">Собираем курс…</p>
            <p className="text-sm text-muted">{planningStatus}</p>
          </div>
        </div>
      )}
    </>
  );
}

function DeleteCourseDialog({
  course,
  onCancel,
}: {
  course: AppCourse;
  onCancel: () => void;
}): ReactElement {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    dialogRef.current?.querySelector("button")?.focus();
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!pending && event.key === "Escape") {
        event.preventDefault();
        onCancel();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onCancel, pending]);

  async function confirm() {
    setPending(true);
    setError("");
    try {
      await removeCourse(course.id);
      onCancel();
    } catch (cause) {
      setError(typeof cause === "string" ? cause : "Не удалось удалить курс.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (!pending && event.target === event.currentTarget) onCancel();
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
            Курс «{course.title}», его уроки, прогресс и карточки будут удалены.
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
            Отмена
          </Button>
          <Button
            type="button"
            className="border-review bg-review text-primary-foreground hover:border-review hover:bg-review"
            disabled={pending}
            onClick={() => { void confirm(); }}
          >
            Удалить
          </Button>
        </div>
        {error && <p role="alert" className="text-sm text-review wrap-anywhere">{error}</p>}
      </div>
    </div>
  );
}

export function CoursesPage(): ReactElement {
  const courses = useSyncExternalStore(subscribeCourses, getCourses);
  const selectedId = useSyncExternalStore(subscribeCourses, getSelectedCourseId);
  const [formOpen, setFormOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<AppCourse | null>(null);
  const deleteTrigger = useRef<HTMLButtonElement | null>(null);

  function closeForm() {
    setFormOpen(false);
  }

  function choose(course: AppCourse) {
    selectCourse(course.id);
    if (course.moduleCount > 0) window.location.hash = "#/roadmap";
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-6 text-center">
      <div className="space-y-2">
        <h2 className="page-title">Курсы</h2>
        <p className="text-sm text-muted">
          {courses.length === 0
            ? "Пока нет ни одного курса. Добавьте первый."
            : "Выберите курс, чтобы продолжить обучение, или добавьте новый."}
        </p>
      </div>

      {courses.length > 0 && (
        <ul className="w-full space-y-3 text-left">
          {courses.map((course) => {
            const active = course.id === selectedId;
            return (
              <li
                key={course.id}
                className={cn(
                  "panel flex items-start gap-3 rounded-2xl p-4",
                  active && "border-primary-line bg-primary-soft",
                )}
              >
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
                    onClick={(event) => {
                      deleteTrigger.current = event.currentTarget;
                      setPendingDelete(course);
                    }}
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

      {pendingDelete && (
        <DeleteCourseDialog
          course={pendingDelete}
          onCancel={() => {
            setPendingDelete(null);
            deleteTrigger.current?.focus();
          }}
        />
      )}
    </div>
  );
}
