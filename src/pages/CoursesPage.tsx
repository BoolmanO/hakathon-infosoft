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
import { OwlMascot, type OwlPose } from "@/components/OwlMascot";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { clarifyCourse, planCourse, type CourseQuestion } from "@/lib/llm";
import {
  attachLibraryBooks,
  deleteDocument,
  listAvailableBooks,
  loadLibraryPlanningSources,
  subscribeDocumentsChanged,
  type KnowledgeDocument,
} from "@/lib/rag-runtime";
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
  const [library, setLibrary] = useState<KnowledgeDocument[]>([]);
  const [pickedBooks, setPickedBooks] = useState<string[]>([]);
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
  const [libraryOpen, setLibraryOpen] = useState(false);
  const busy = asking || step === "planning";

  useEffect(() => {
    if (step === "input") titleRef.current?.focus();
    if (step === "clarify") firstAnswerRef.current?.focus();
  }, [step]);

  // Список всех имеющихся лекций: общая библиотека и файлы, загруженные в курсы.
  // Перечитываем при открытии формы и при возврате к шагу ввода, чтобы только что
  // добавленные или удалённые в «Базе знаний» файлы были видны сразу,
  // а не только после перезапуска приложения.
  useEffect(() => {
    if (!isTauri()) return;
    let active = true;
    function refresh() {
      listAvailableBooks().then(
        (books) => { if (active) setLibrary(books); },
        () => { if (active) setLibrary([]); },
      );
    }
    refresh();
    const unsubscribe = subscribeDocumentsChanged(refresh);
    return () => { active = false; unsubscribe(); };
  }, [step, libraryOpen]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || step !== "input") return;

    // Если выбраны документы из базы знаний, название и описание не обязательны:
    // план курса можно построить прямо по содержанию выбранных лекций.
    const hasSources = pickedBooks.length > 0;
    const nextTitleError = title.trim() || hasSources ? "" : "Заполните это поле.";
    const nextDescriptionError = description.trim() || hasSources ? "" : "Заполните это поле.";
    setTitleError(nextTitleError);
    setDescriptionError(nextDescriptionError);

    // Оба поля пустые: показываем две отдельные подписи и не пишем общую строку.
    if (nextTitleError || nextDescriptionError) {
      if (nextTitleError) titleRef.current?.focus();
      else descriptionRef.current?.focus();
      return;
    }

    // Уточнять нечего, если текст не введён: сразу собираем курс по учебникам.
    if (!title.trim() && !description.trim()) {
      await createWithPlan([]);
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
      const courseTitle = title.trim() || "Курс по базе знаний";
      const courseDescription = description.trim() || "Составь учебный курс на основе выбранных учебников.";
      const answered = asked.map(({ id, text }) => ({ question: text, answer: answers[id] ?? "" }));
      const sources = pickedBooks.length ? await loadLibraryPlanningSources(pickedBooks) : [];
      setPlanningStatus("ИИ подбирает модули и темы уроков.");
      const plan = await planCourse(courseTitle, courseDescription, answered, sources);
      const created = await addCourse(
        title.trim() || plan.title,
        description.trim() || plan.summary,
        plan,
        pickedBooks.length ? async (course) => {
          setPlanningStatus("Подключаем учебники к курсу.");
          await openPlannedLearning(course, plan);
          await attachLibraryBooks(course.id, pickedBooks);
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
          <div className="space-y-1">
            <Button type="button" variant="outline" disabled={busy} onClick={() => setLibraryOpen(true)}>
              Документы из базы знаний
            </Button>
            <p className="text-sm text-muted">
              {pickedBooks.length
                ? `Выбрано для курса: ${pickedBooks.length}`
                : library.length ? "База знаний не выбрана." : "В базе знаний пока нет документов."}
            </p>
          </div>
        )}
        <label className="block space-y-1">
          <span className="text-sm text-muted">Название курса ({pickedBooks.length ? "необязательно" : "обязательно"})</span>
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
          <span className="text-sm text-muted">Чему посвящён курс ({pickedBooks.length ? "необязательно" : "обязательно"})</span>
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

      {libraryOpen && (
        <LibraryPickerDialog
          books={library}
          picked={pickedBooks}
          onToggle={(id, checked) => setPickedBooks((previous) => (
            checked ? [...previous, id] : previous.filter((item) => item !== id)
          ))}
          onDeleted={(id) => {
            setLibrary((previous) => previous.filter((book) => book.id !== id));
            setPickedBooks((previous) => previous.filter((item) => item !== id));
          }}
          onClose={() => setLibraryOpen(false)}
        />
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

/**
 * Небольшое окно выбора баз знаний курса: список загруженных документов
 * с отметкой источников и удалением ненужных.
 */
function LibraryPickerDialog({
  books,
  picked,
  onToggle,
  onDeleted,
  onClose,
}: {
  books: KnowledgeDocument[];
  picked: string[];
  onToggle: (id: string, checked: boolean) => void;
  onDeleted: (id: string) => void;
  onClose: () => void;
}): ReactElement {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const target = dialogRef.current?.querySelector<HTMLElement>("input, button");
    target?.focus();
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        // Пока идёт удаление, закрывать окно нельзя.
        if (removing) return;
        onClose();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, removing]);

  async function remove(book: KnowledgeDocument) {
    if (removing) return;
    setRemoving(book.id);
    setError("");
    try {
      await deleteDocument(book.id);
      onDeleted(book.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось удалить документ.");
    } finally {
      setRemoving(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="library-picker-title"
        className="panel w-full max-w-md space-y-3 text-left"
      >
        <h3 id="library-picker-title" className="text-base font-semibold">База знаний</h3>
        <p className="text-sm text-muted">Отметьте документы, которые ИИ учтёт при создании курса.</p>

        {books.length ? (
          <ul className="max-h-64 space-y-1 overflow-y-auto">
            {books.map((book) => (
              <li key={book.id} className="flex items-center justify-between gap-2 rounded-md border border-line px-2 py-1.5">
                <label className="flex min-w-0 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={picked.includes(book.id)}
                    onChange={(event) => onToggle(book.id, event.target.checked)}
                  />
                  <span className="min-w-0 wrap-anywhere">{book.filename}</span>
                </label>
                <Button
                  type="button"
                  variant="outline"
                  disabled={removing === book.id}
                  aria-label={`Удалить ${book.filename}`}
                  onClick={() => void remove(book)}
                >
                  {removing === book.id ? "Удаляем…" : "Удалить"}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">В базе знаний пока нет документов.</p>
        )}

        {error && <p role="alert" className="text-sm text-review">{error}</p>}

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={onClose}
            disabled={Boolean(removing)}
          >
            {removing ? "Удаляем…" : "Готово"}
          </Button>
        </div>
      </div>
    </div>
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
