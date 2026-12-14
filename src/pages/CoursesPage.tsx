import ArrowRight from "lucide-react/icons/arrow-right";
import Play from "lucide-react/icons/play";
import FolderOpen from "lucide-react/icons/folder-open";
import books from "@/assets/books.svg?no-inline";
import { Input } from "@/components/ui/input";
import Layers from "lucide-react/icons/layers";
import BookOpen from "lucide-react/icons/book-open";
import Plus from "lucide-react/icons/plus";
import Trash2 from "lucide-react/icons/trash-2";
import "./study.css";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactElement,
} from "react";
import { isTauri } from "@tauri-apps/api/core";
import { Button } from "@/components/ui/button";
import { CoursePlanning, type CoursePlanningPhase } from "@/components/CoursePlanning";
import { cn } from "@/lib/utils";
import { loadLlmSettings, normalizeLlmBaseUrl } from "@/lib/llm-settings";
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
  getCourseLoadIssues,
  getSelectedCourseId,
  removeCourse,
  selectCourse,
  subscribeCourses,
  type AppCourse,
} from "@/providers/courses";

const lessonCountRules = new Intl.PluralRules("ru");
const lessonForms = { one: "урок", few: "урока", many: "уроков", other: "уроков", zero: "уроков", two: "урока" };

function moduleLabel(count: number): string {
  if (count === 0) return "Без содержимого";
  const mod10 = count % 10;
  const mod100 = count % 100;
  const word = mod10 === 1 && mod100 !== 11 ? "модуль"
    : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? "модуля"
    : "модулей";
  return `${count} ${word}`;
}

function keepDialogFocus(event: ReactKeyboardEvent<HTMLDivElement>) {
  if (event.key !== "Tab") return;
  const controls = event.currentTarget.querySelectorAll<HTMLElement>(
    "button:not(:disabled), input:not(:disabled), textarea:not(:disabled)",
  );
  const first = controls[0];
  const last = controls[controls.length - 1];
  if (!first || event.target !== (event.shiftKey ? first : last)) return;
  event.preventDefault();
  (event.shiftKey ? last : first).focus();
}

function AddCourseForm({ onClose }: { onClose: () => void }): ReactElement {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [library, setLibrary] = useState<KnowledgeDocument[]>([]);
  const [pickedBooks, setPickedBooks] = useState<string[]>([]);
  const [planningPhase, setPlanningPhase] = useState<CoursePlanningPhase>("planning");
  const [titleError, setTitleError] = useState("");
  const titleRef = useRef<HTMLInputElement>(null);
  const libraryTrigger = useRef<HTMLButtonElement | null>(null);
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
    if (asking) return;
    if (step === "input") titleRef.current?.focus();
    if (step === "clarify") firstAnswerRef.current?.focus();
  }, [asking, step]);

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

    if (!title.trim() && !pickedBooks.length) {
      setTitleError("Заполни название или выбери документы.");
      titleRef.current?.focus();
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
    setPlanningPhase(pickedBooks.length ? "sources" : "planning");
    setStep("planning");
    try {
      const courseTitle = title.trim() || "Курс по базе знаний";
      const courseDescription = description.trim() || "Составь учебный курс на основе выбранных учебников.";
      const answered = asked.map(({ id, text }) => ({ question: text, answer: answers[id] ?? "" }));
      const sources = pickedBooks.length ? await loadLibraryPlanningSources(pickedBooks) : [];
      setPlanningPhase("planning");
      const plan = await planCourse(courseTitle, courseDescription, answered, sources);
      setPlanningPhase("saving");
      const created = await addCourse(
        title.trim() || plan.title,
        description.trim() || plan.summary,
        plan,
        async (course) => {
          await openPlannedLearning(course, plan);
          if (pickedBooks.length) {
            setPlanningPhase("attaching");
            await attachLibraryBooks(course.id, pickedBooks);
            setPlanningPhase("saving");
          }
        },
      );
      if (!created) {
        setError("Курс с таким названием уже есть.");
        setStep("input");
        return;
      }
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : typeof cause === "string" ? cause : "Не удалось собрать курс.");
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
        className={cn("panel w-full space-y-(--space-12) rounded-16 text-left", step !== "input" && "opacity-60")}
        onSubmit={submit}
        aria-busy={busy}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !busy) onClose();
        }}
      >
        <h3 className="text-base font-semibold">Новый курс</h3>
        {isTauri() && (
          <div className="space-y-(--space-3)">
            <Button type="button" variant="outline" disabled={busy} onClick={(event) => {
              libraryTrigger.current = event.currentTarget;
              setLibraryOpen(true);
            }}>
              Документы из базы знаний
            </Button>
            <p className="text-sm text-muted">
              {pickedBooks.length
                ? `Выбрано для курса: ${pickedBooks.length}`
                : library.length ? "База знаний не выбрана." : "В базе знаний пока нет документов."}
            </p>
          </div>
        )}
        <label className="block space-y-(--space-3)">
          <span className="text-sm text-muted">Название курса ({pickedBooks.length ? "необязательно" : "обязательно"})</span>
          <Input
            ref={titleRef}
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
            <span id="course-title-error" role="alert" className="block text-sm text-error">{titleError}</span>
          )}
        </label>
        <label className="block space-y-(--space-3)">
          <span className="text-sm text-muted">Цель обучения (необязательно)</span>
          <textarea
            className="control w-full min-h-20 resize-y"
            value={description}
            disabled={busy}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Например, научиться считать производные степенных функций"
          />
        </label>
        <div className="flex flex-wrap gap-(--space-6)">
          <Button type="submit" disabled={busy}>
            {busy && step === "input" ? "Готовим вопросы…" : "Добавить"}
          </Button>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Отмена</Button>
        </div>
        {step === "input" && error && <p role="alert" className="wrap-break-word text-sm text-error">{error}</p>}
      </form>

      {step === "clarify" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center shade p-(--space-12)">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="course-clarify-title"
            className="panel floating-surface max-h-[85dvh] w-full max-w-lg space-y-(--space-12) overflow-y-auto text-left"
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                backToInput();
              }
              keepDialogFocus(event);
            }}
          >
            <h3 id="course-clarify-title" className="text-base font-semibold">Уточним детали курса</h3>
            <p className="text-sm text-muted">
              Ответы помогут точнее подобрать модули и темы уроков.
            </p>
            {questions.map(({ id, text }, index) => (
              <label key={id} className="block space-y-(--space-3)">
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
            <div className="flex flex-wrap gap-(--space-6)">
              <Button type="button" onClick={() => { void createWithPlan(questions); }}>Создать курс</Button>
              <Button type="button" variant="outline" onClick={() => { void createWithPlan(questions); }}>Пропустить вопросы</Button>
              <Button type="button" variant="outline" onClick={backToInput}>Назад</Button>
            </div>
            {error && <p role="alert" className="wrap-break-word text-sm text-error">{error}</p>}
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
          onClose={() => {
            setLibraryOpen(false);
            libraryTrigger.current?.focus();
          }}
        />
      )}

      {busy && (
        <CoursePlanning phase={asking ? "clarifying" : planningPhase} subject={title.trim()} hasSources={pickedBooks.length > 0} />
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
    <div className="fixed inset-0 z-50 flex items-center justify-center shade p-(--space-12)">
      <div
        ref={dialogRef}
        onKeyDown={keepDialogFocus}
        role="dialog"
        aria-modal="true"
        aria-labelledby="library-picker-title"
        className="panel floating-surface max-h-[85dvh] w-full max-w-md overflow-y-auto space-y-(--space-12) text-left"
      >
        <h3 id="library-picker-title" className="text-base font-semibold">База знаний</h3>
        <p className="text-sm text-muted">Отметьте документы, которые ИИ учтёт при создании курса.</p>

        {books.length ? (
          <ul className="max-h-64 space-y-(--space-3) overflow-y-auto">
            {books.map((book) => (
              <li key={book.id} className="flex items-center justify-between gap-(--space-6) rounded-8 border border-line px-(--space-6) py-(--space-6)">
                <label className="flex min-w-0 items-center gap-(--space-6) text-sm">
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

        {error && <p role="alert" className="text-sm text-error">{error}</p>}

        <div className="flex flex-wrap gap-(--space-6)">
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
      className="fixed inset-0 z-50 flex items-center justify-center shade p-(--space-12)"
      onMouseDown={(event) => {
        if (!pending && event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        onKeyDown={keepDialogFocus}
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-course-title"
        aria-describedby="delete-course-description"
        className="panel floating-surface max-h-[85dvh] w-full max-w-sm space-y-(--space-12) overflow-y-auto"
      >
        <div className="space-y-(--space-3)">
          <h2 id="delete-course-title" className="text-lg font-semibold">
            Удалить курс?
          </h2>
          <p id="delete-course-description" className="text-sm text-muted">
            Курс «{course.title}», его уроки, прогресс и карточки будут удалены.
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-(--space-6)">
          <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
            Отмена
          </Button>
          <Button
            type="button"
            className="border-error bg-error text-error-foreground hover:border-error hover:bg-error"
            disabled={pending}
            onClick={() => { void confirm(); }}
          >
            Удалить
          </Button>
        </div>
        {error && <p role="alert" className="text-sm text-error wrap-anywhere">{error}</p>}
      </div>
    </div>
  );
}

export function CoursesPage(): ReactElement {
  const courses = useSyncExternalStore(subscribeCourses, getCourses);
  const loadIssues = useSyncExternalStore(subscribeCourses, getCourseLoadIssues);
  const selectedId = useSyncExternalStore(subscribeCourses, getSelectedCourseId);
  const [formOpen, setFormOpen] = useState(false);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<AppCourse | null>(null);
  const deleteTrigger = useRef<HTMLButtonElement | null>(null);
  const addTrigger = useRef<HTMLButtonElement>(null);
  const restoreAddFocus = useRef(false);

  useEffect(() => {
    if (!formOpen && restoreAddFocus.current) {
      restoreAddFocus.current = false;
      addTrigger.current?.focus();
    }
  }, [formOpen]);

  async function openForm() {
    setOpenError("");
    if (!isTauri()) {
      setOpenError("Создание курсов доступно в приложении Kerno.");
      return;
    }
    setOpening(true);
    try {
      const settings = await loadLlmSettings();
      try {
        normalizeLlmBaseUrl(settings.baseUrl);
        if (!settings.model.trim()) throw new Error();
      } catch {
        window.location.hash = "#/settings/course-setup";
        return;
      }
      setFormOpen(true);
    } catch {
      setOpenError("Не удалось прочитать настройки провайдера ИИ.");
    } finally {
      setOpening(false);
    }
  }

  function closeForm() {
    restoreAddFocus.current = true;
    setFormOpen(false);
  }

  function choose(course: AppCourse) {
    selectCourse(course.id);
    window.location.hash = "#/learning";
  }

  const addButton = (
    <Button ref={addTrigger} type="button" className="max-w-full self-start" disabled={opening}
      onClick={() => { void openForm(); }}>
      <Plus aria-hidden="true" />
      {opening ? "Проверяем настройки…" : "Добавить курс"}
    </Button>
  );

  return (
    <div className="flex w-full flex-col gap-(--space-24)">
      <header className="flex flex-wrap items-end justify-between gap-(--space-12)">
        <div className="min-w-0 space-y-(--space-6)">
          {courses.length > 0 && <p className="study-eyebrow">Учебная библиотека</p>}
          <h1 className="page-title">Курсы</h1>
          {courses.length > 0 && <p className="text-sm text-muted">Выбери курс, чтобы продолжить с того места, где остановился.</p>}
        </div>
        {courses.length > 0 && !formOpen && (
          <div className="flex flex-wrap gap-(--space-6)">
            {addButton}
            <Button asChild variant="outline"><a href="#/demo">Демоурок</a></Button>
          </div>
        )}
      </header>

      {loadIssues.length > 0 && (
        <details className="panel border-quaternary-line bg-quaternary-soft text-sm">
          <summary className="cursor-pointer font-semibold">Не удалось открыть некоторые курсы ({loadIssues.length})</summary>
          <p className="mt-(--space-6) text-muted">Их записи не удалены. Остальные курсы доступны; после исправления данных перезапусти Kerno.</p>
          <ul className="mt-(--space-6) list-disc pl-(--space-24)">
            {loadIssues.map(({ id, title }) => <li className="wrap-anywhere" key={id}>{title}</li>)}
          </ul>
        </details>
      )}

      {courses.length === 0 && !formOpen && (
        <section className="course-empty panel" aria-labelledby="first-course-title">
          <img src={books} width={254} height={184} alt="" />
          <h2 id="first-course-title">Создай первый курс</h2>
          <p>Укажи тему или выбери материалы. Kerno составит план уроков, которые можно проходить в своём темпе.</p>
          <div className="flex flex-wrap justify-center gap-3">
            {addButton}
            <Button asChild variant="outline">
              <a href="#/demo"><Play aria-hidden="true" />Демоурок</a>
            </Button>
          </div>
          <a href="#/knowledge" className="study-inline-link text-secondary">
            <FolderOpen aria-hidden="true" />Открыть базу знаний
          </a>
        </section>
      )}

      {courses.length > 0 && (
        <ul className="study-course-grid" aria-label="Список курсов">
          {courses.map((course) => {
            const active = course.id === selectedId;
            const lessons = course.plan?.modules.reduce((count, module) => count + module.lessons.length, 0) ?? 0;
            return (
              <li key={course.id} className="panel study-course-card" data-active={active || undefined}>
                <div className="study-course-top">
                  <BookOpen className="study-course-icon" aria-hidden="true" />
                  {active && <span className="study-chip">Текущий курс</span>}
                </div>
                <h2>{course.title}</h2>
                {course.description && <p className="study-course-description">{course.description}</p>}
                <p className="study-course-meta">
                  <Layers aria-hidden="true" />{moduleLabel(course.moduleCount)}
                  {lessons > 0 && <><span aria-hidden="true">·</span>{lessons} {lessonForms[lessonCountRules.select(lessons)]}</>}
                </p>
                <div className="study-course-actions">
                  <Button type="button" variant={active ? "default" : "outline"} onClick={() => choose(course)}
                    aria-label={`${active ? "Продолжить" : "Открыть"} курс «${course.title}»`}>
                    <span>{active ? "Продолжить" : "Открыть курс"}</span><ArrowRight aria-hidden="true" />
                  </Button>
                  <button type="button" className="study-course-delete" aria-label={`Удалить курс «${course.title}»`}
                    onClick={(event) => {
                      deleteTrigger.current = event.currentTarget;
                      setPendingDelete(course);
                    }}>
                    <Trash2 aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {formOpen && <AddCourseForm onClose={closeForm} />}
      {opening && <p role="status" className="sr-only">Проверяем настройки провайдера ИИ.</p>}

      {openError && <p role="alert" className="text-sm text-error">{openError}</p>}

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
