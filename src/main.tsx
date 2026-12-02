import BookOpen from "lucide-react/icons/book-open";
import CalendarDays from "lucide-react/icons/calendar-days";
import ChartColumn from "lucide-react/icons/chart-column";
import FolderOpen from "lucide-react/icons/folder-open";
import GraduationCap from "lucide-react/icons/graduation-cap";
import ListChecks from "lucide-react/icons/list-checks";
import Layers from "lucide-react/icons/layers";
import Map from "lucide-react/icons/map";
import Repeat from "lucide-react/icons/repeat";
import SettingsIcon from "lucide-react/icons/settings";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { CurrentModule } from "@/components/CurrentModule";
import { KnowledgeBase } from "@/components/KnowledgeBase";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AllReviews } from "@/pages/AllReviews";
import { CoursesPage } from "@/pages/CoursesPage";
import { DiagnosticsPage } from "@/pages/DiagnosticsPage";
import { FlashcardReviewPage } from "@/pages/FlashcardReview";
import { LearningPage } from "@/pages/LearningPage";
import { LessonPage } from "@/pages/LessonPage";
import { ModuleExam } from "@/pages/ModuleExam";
import { PlannedLessonPage } from "@/pages/PlannedLessonPage";
import { LearningContext, openLearning, openPlannedLearning, useLearning, type Learning } from "@/providers/learning";
import { getCourses, getSelectedCourseId, selectCourse, subscribeCourses, type AppCourse } from "@/providers/courses";
import { Button } from "@/components/ui/button";
import { OwlMascot, type OwlPose } from "@/components/OwlMascot";
import { WelcomeScreen } from "@/pages/WelcomeScreen";
import { RoadmapPage } from "@/pages/RoadmapPage";
import { ReviewStats } from "@/pages/ReviewStats";
import { Settings } from "@/pages/Settings";
import { getLessonSources } from "@/lib/rag-runtime";
import "./styles.css";

const sections = [
  { id: "courses", href: "#/courses", label: "Курсы", Icon: Layers, iconColor: "text-primary" },
  { id: "learning", href: "#/learning", label: "Обучение", Icon: GraduationCap, iconColor: "text-primary" },
  { id: "roadmap", href: "#/roadmap", label: "Курс", Icon: Map, iconColor: "text-secondary" },
  { id: "lesson", href: "#/lesson", label: "Урок", Icon: BookOpen, iconColor: "text-quaternary" },
  { id: "review", href: "#/review", label: "Повторение", Icon: Repeat, iconColor: "text-tertiary" },
  { id: "all-reviews", href: "#/all-reviews", label: "Все повторения", Icon: Layers, iconColor: "text-tertiary" },
  { id: "diagnostics", href: "#/diagnostics", label: "Диагностика", Icon: ListChecks, iconColor: "text-primary" },
] as const;

const sidebarItemClassName =
  "relative flex min-h-8 items-center justify-center gap-2 rounded-md text-sm text-muted hover:bg-fill hover:text-ink sm:justify-start sm:px-2.5 max-sm:focus-visible:after:absolute max-sm:focus-visible:after:inset-x-3 max-sm:focus-visible:after:bottom-1 max-sm:focus-visible:after:h-0.5 max-sm:focus-visible:after:bg-ink";

/** Своя поза совы для заголовка каждого раздела. */
const POSE_BY_PAGE: Partial<Record<string, OwlPose>> = {
  learning: "reading",
  roadmap: "thinking",
  lesson: "explains",
  review: "sleeping",
  diagnostics: "thinking",
  knowledge: "reading",
  settings: "idle",
  exam: "explains",
};
const navLinkClassName = `${sidebarItemClassName} aria-[current=page]:bg-primary-soft aria-[current=page]:font-semibold aria-[current=page]:text-primary`;
const cardCountFormatter = new Intl.PluralRules("ru");
const cardForms = { zero: "карточек", one: "карточка", two: "карточки", few: "карточки", many: "карточек", other: "карточек" };

function subscribeToLocation(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function getRoute() {
  return window.location.hash;
}

function App({ builtinLearning }: { builtinLearning: Learning }) {
  const courses = useSyncExternalStore(subscribeCourses, getCourses);
  const selectedId = useSyncExternalStore(subscribeCourses, getSelectedCourseId);
  const planned = courses.find(({ id, builtin }) => id === selectedId && !builtin);
  return planned
    ? <PlannedCourseWorkspace key={planned.id} course={planned} />
    : <LearningContext.Provider value={builtinLearning}><Workspace /></LearningContext.Provider>;
}

function PlannedCourseWorkspace({ course }: { course: AppCourse }) {
  const [learning, setLearning] = useState<Learning>();
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    openPlannedLearning(course, course.plan, getLessonSources).then(
      (loaded) => { if (active) setLearning(loaded); },
      (error: unknown) => {
        if (!active) return;
        console.error("Kerno planned course initialization failed", error);
        setLoadError(true);
      },
    );
    return () => { active = false; };
  }, [course, attempt]);

  if (learning) return <LearningContext.Provider value={learning}><Workspace planned={course} /></LearningContext.Provider>;
  return (
    <main className="m-5 space-y-3">
      <h1 className="text-lg font-semibold">{course.title}</h1>
      {loadError ? (
        <>
          <p role="alert" className="text-sm text-error">Не удалось открыть хранилище курса.</p>
          <Button type="button" onClick={() => { setLoadError(false); setAttempt((value) => value + 1); }}>Повторить</Button>
          <Button asChild variant="outline" className="ml-2"><a href="#/courses" onClick={() => {
            const builtin = getCourses().find((entry) => entry.builtin);
            if (builtin) selectCourse(builtin.id);
          }}>К курсам</a></Button>
        </>
      ) : <p role="status" className="text-sm text-muted">Загружаем курс…</p>}
    </main>
  );
}

function Workspace({ planned }: { planned?: AppCourse }) {
  const learning = useLearning();
  const route = useSyncExternalStore(subscribeToLocation, getRoute);
  const [, section, entityId] = route.split("/");
  const page = section === ""
    ? "welcome"
    : section === "knowledge" || section === "settings" || section === "exam" || section === "courses" || section === "stats"
      ? section
      : sections.find(({ id }) => id === section)?.id ?? "courses";
  const snapshot = useSyncExternalStore(learning.subscribe, learning.getSnapshot);
  const course = learning.getCourse();
  const roadmapCourse = planned?.plan ? {
    ...course, title: planned.plan.title || course.title, description: planned.plan.summary || course.description,
  } : course;
  const modules = learning.getRoadmap();
  const currentLesson = learning.getNextLesson();
  const currentModule = modules.find(({ lessons }) => lessons.some(({ id }) => id === currentLesson?.id)) ?? modules.at(-1);
  const topicById = (id: string) => modules.flatMap(({ lessons }) => lessons).find((topic) => topic.id === id);
  const selectedLesson = entityId ? topicById(entityId) : currentLesson;
  const reviewLesson = page === "review" && entityId ? topicById(entityId) : undefined;
  const [, setClockTick] = useState(0);
  const now = new Date();
  const queue = learning.listDueCards(now);
  const dueCards = queue.length;
  const today = `${dueCards} ${cardForms[cardCountFormatter.select(dueCards)]}`;
  const pageTitle = page === "courses" ? "Курсы"
    : page === "review" ? "Карточки повторения"
    : page === "stats" ? "Статистика повторения"
    : page === "all-reviews" ? "Все повторения"
    : page === "knowledge" ? "База знаний"
    : page === "settings" ? "Настройки"
    : page === "exam" ? "Контрольная"
    : sections.find(({ id }) => id === page)?.label;

  useEffect(() => {
    const scheduledAt = now.getTime();
    const nextDue = snapshot.cards.reduce((next, { schedule }) => {
      const due = Date.parse(schedule.dueAt);
      return due > scheduledAt ? Math.min(due, next) : next;
    }, Infinity);
    if (!Number.isFinite(nextDue)) return;
    const delay = Math.min(Math.max(0, nextDue - Date.now()), 2_147_483_647);
    const timer = window.setTimeout(() => setClockTick((tick) => tick + 1), delay);
    return () => window.clearTimeout(timer);
  });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  useEffect(() => {
    // A file dropped outside the library must not replace the current page.
    function preventFileNavigation(event: DragEvent) {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    }
    window.addEventListener("dragover", preventFileNavigation);
    window.addEventListener("drop", preventFileNavigation);
    return () => {
      window.removeEventListener("dragover", preventFileNavigation);
      window.removeEventListener("drop", preventFileNavigation);
    };
  }, []);

  if (page === "welcome") {
    return <WelcomeScreen onStart={() => { window.location.hash = "#/courses"; }} />;
  }

  return (
    <div className="grid min-h-dvh grid-cols-[3.5rem_minmax(0,1fr)] sm:grid-cols-[13rem_minmax(0,1fr)]">
      <header className="sticky top-0 flex h-dvh flex-col self-start border-r border-line bg-surface px-1.5 py-2 sm:px-3 sm:py-3">
        <a
          className="flex min-h-8 shrink-0 items-center justify-center rounded-md text-lg font-semibold tracking-tight text-primary sm:justify-start sm:px-2.5"
          href="#/"
        >
          <span aria-hidden="true" className="sm:hidden">K</span>
          <span className="sr-only sm:not-sr-only">Kerno</span>
        </a>

        <div className="min-h-0 flex-1 overflow-y-auto py-2">
          <nav className="flex flex-col gap-0.5" aria-label="Основная навигация">
            {currentModule && <CurrentModule module={currentModule} />}
            {sections.filter(({ id }) => !planned || id !== "diagnostics").map(({ id, href, label, Icon, iconColor }) => (
              <a key={id} className={navLinkClassName}
                href={id === "lesson" && currentLesson ? `#/lesson/${currentLesson.id}` : href}
                aria-current={page === id || (id === "roadmap" && page === "exam") ? "page" : undefined}
              >
                <Icon aria-hidden="true" className={`size-4.5 shrink-0 ${iconColor}`} />
                <span className="sr-only sm:not-sr-only">{label}</span>
              </a>
            ))}
          </nav>

          <div className="mt-2 border-t border-line pt-2">
            <a
              className={`${navLinkClassName} ${page === "knowledge" ? "" : "sm:hidden"}`}
              href="#/knowledge"
              aria-current={page === "knowledge" ? "page" : undefined}
            >
              <FolderOpen aria-hidden="true" className="size-4.5 shrink-0 text-secondary" />
              <span className="sr-only sm:not-sr-only">База знаний</span>
            </a>
            {page !== "knowledge" && (
              <div className="hidden sm:block">
                <KnowledgeBase key={course.id} courseId={course.id} compact />
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 space-y-1 border-t border-line pt-2">
          <a className={sidebarItemClassName} href="#/review" aria-label={`Сегодня к повторению: ${today}`}>
            <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-tertiary" />
            <span aria-hidden="true" className="text-xs font-semibold text-tertiary tabular-nums sm:hidden">{dueCards}</span>
            <span className="hidden leading-tight sm:block">
              <span className="block text-xs">Ждут повтора</span>
              <span className="block text-xs font-semibold text-tertiary tabular-nums">{today}</span>
            </span>
          </a>
          <a className={sidebarItemClassName} href="#/stats" aria-label="Статистика карточек по дням">
            <ChartColumn aria-hidden="true" className="size-4 shrink-0 text-review" />
            <span className="hidden leading-tight sm:block">Статистика</span>
            <span className="sr-only sm:hidden">Статистика</span>
          </a>
          <ThemeToggle className={`${sidebarItemClassName} w-full`} />
          <a className={navLinkClassName} href="#/settings" aria-current={page === "settings" ? "page" : undefined}>
            <SettingsIcon aria-hidden="true" className="size-4.5 shrink-0" />
            <span className="sr-only sm:not-sr-only">Настройки</span>
          </a>
        </div>
      </header>

      <main className="mx-auto w-full min-w-0 max-w-4xl px-4 py-5 sm:px-6 lg:px-8">
        {page !== "courses" && (
          <div className="mb-5 flex items-center gap-3">
            <OwlMascot
              pose={POSE_BY_PAGE[page] ?? "idle"}
              className="h-12 w-auto shrink-0 drop-shadow-sm"
            />
            <h1 className="page-title wrap-break-word">{pageTitle}</h1>
          </div>
        )}
        {page === "courses" && <CoursesPage />}
        {page === "learning" && <LearningPage course={course} lesson={currentLesson} hasContent={modules.some(({ lessons }) => lessons.length > 0)} />}
        {page === "roadmap" && <RoadmapPage course={roadmapCourse} modules={modules} />}
        {page === "lesson" && (selectedLesson
          ? planned
            ? <PlannedLessonPage key={selectedLesson.id} topic={selectedLesson} />
            : <LessonPage key={selectedLesson.id} lesson={learning.getLesson(selectedLesson.id)} />
          : <a className="text-primary underline underline-offset-4" href="#/roadmap">
              {entityId ? "Урок не найден. К курсу" : "Все уроки пройдены. К курсу"}
            </a>)}
        {page === "exam" && <ModuleExam key={entityId} module={modules.find(({ id }) => id === entityId)} planned={Boolean(planned)} />}
        {page === "review" && <FlashcardReviewPage key={reviewLesson?.id ?? course.id}
          queue={reviewLesson ? queue.filter(({ lessonId }) => lessonId === reviewLesson.id) : queue}
          lesson={reviewLesson}
        />}
        {page === "all-reviews" && <AllReviews />}
        {page === "stats" && <ReviewStats />}
        {page === "diagnostics" && (planned ? <p className="panel text-sm">Диагностика доступна во встроенном курсе Python.</p> : <DiagnosticsPage />)}
        {page === "settings" && <Settings />}
        {page === "knowledge" && (
          <div className="panel"><KnowledgeBase key={course.id} courseId={course.id} /></div>
        )}
      </main>
    </div>
  );
}

const root = createRoot(document.getElementById("root")!);

async function start() {
  root.render(<p role="status" className="m-5 text-sm text-muted">Загружаем прогресс…</p>);
  try {
    const learning = await openLearning();
    root.render(<App builtinLearning={learning} />);
  } catch (error) {
    console.error("Kerno learning initialization failed", error);
    root.render(
      <main className="m-5 space-y-3">
        <h1 className="page-title">Kerno</h1>
        <p role="alert">Не удалось открыть хранилище обучения.</p>
        <Button type="button" onClick={() => { void start(); }}>Повторить</Button>
      </main>,
    );
  }
}

void start();
