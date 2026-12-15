import { invoke, isTauri } from "@tauri-apps/api/core";
import CalendarDays from "lucide-react/icons/calendar-days";
import FolderOpen from "lucide-react/icons/folder-open";
import GraduationCap from "lucide-react/icons/graduation-cap";
import Layers from "lucide-react/icons/layers";
import Repeat from "lucide-react/icons/repeat";
import ChevronLeft from "lucide-react/icons/chevron-left";
import SettingsIcon from "lucide-react/icons/settings";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { CurrentModule } from "@/components/CurrentModule";
import { KnowledgeBase } from "@/components/KnowledgeBase";
import { ThemeToggle } from "@/components/ThemeToggle";
import { CoursesPage } from "@/pages/CoursesPage";
import { DemoPage } from "@/pages/DemoPage";
import { AllReviews } from "@/pages/AllReviews";
import { FlashcardReviewPage } from "@/pages/FlashcardReview";
import { LearningPage } from "@/pages/LearningPage";
import { ModuleExam } from "@/pages/ModuleExam";
import { PlannedLessonPage } from "@/pages/PlannedLessonPage";
import { LearningContext, openPlannedLearning, type Learning } from "@/providers/learning";
import { getCourses, getSelectedCourseId, initializeCourses, subscribeCourses, type AppCourse } from "@/providers/courses";
import { GlassLayer } from "@/components/liquid-glass/glass-layer";
import { Button } from "@/components/ui/button";
import { WelcomeScreen } from "@/pages/WelcomeScreen";
import { RoadmapPage } from "@/pages/RoadmapPage";
import { ReviewStats } from "@/pages/ReviewStats";
import type { LearningSnapshot } from "@/providers/mock/learning";
import { Settings } from "@/pages/Settings";
import { TodayPage } from "@/pages/TodayPage";
import { getLessonSources } from "@/lib/rag-runtime";
import appIcon from "@/assets/book.svg?no-inline";
import "katex/dist/katex.min.css";
import "./styles.css";
import "./components/lesson-diagram.css";

const sections = [
  { id: "today", href: "#/today", Icon: CalendarDays, iconColor: "text-primary" },
  { id: "courses", href: "#/courses", Icon: Layers, iconColor: "text-primary" },
  { id: "learning", href: "#/learning", Icon: GraduationCap, iconColor: "text-primary" },
  { id: "review", href: "#/review", Icon: Repeat, iconColor: "text-tertiary" },
  { id: "knowledge", href: "#/knowledge", Icon: FolderOpen, iconColor: "text-secondary" },
] as const;

const pageTitles = {
  today: "На сегодня",
  courses: "Курсы",
  learning: "Обучение",
  roadmap: "Карта курса",
  lesson: "Урок",
  exam: "Контрольная",
  review: "Карточки повторения",
  "all-reviews": "Все карточки",
  stats: "Статистика повторения",
  knowledge: "База знаний",
  settings: "Настройки",
};

const learningSubpages = new Set(["roadmap", "lesson", "exam"]);
const reviewSubpages = new Set(["all-reviews", "stats"]);
const emptySnapshot: LearningSnapshot = { completed: [], skipped: [], attempts: [], cards: [], reviews: [] };
const getEmptySnapshot = () => emptySnapshot;
const subscribeEmpty = () => () => {};

const sidebarKey = "kerno.sidebar.collapsed";
const narrowWindow = window.matchMedia("(max-width: 839px)");

function readSidebarCollapsed() {
  try {
    return localStorage.getItem(sidebarKey) === "1";
  } catch {
    return false;
  }
}

function subscribeToNarrowWindow(onChange: () => void) {
  narrowWindow.addEventListener("change", onChange);
  return () => narrowWindow.removeEventListener("change", onChange);
}

function isNarrowWindow() {
  return narrowWindow.matches;
}

const cardCountFormatter = new Intl.PluralRules("ru");
const cardForms = { zero: "карточек", one: "карточка", two: "карточки", few: "карточки", many: "карточек", other: "карточек" };

function subscribeToLocation(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function getRoute() {
  return window.location.hash;
}

function App() {
  const courses = useSyncExternalStore(subscribeCourses, getCourses);
  const selectedId = useSyncExternalStore(subscribeCourses, getSelectedCourseId);
  const route = useSyncExternalStore(subscribeToLocation, getRoute);
  if (route === "#/demo" || route === "#/demo/review" || route === "#/demo/review/mistakes") {
    return <DemoPage review={route !== "#/demo"} mistakesOnly={route.endsWith("/mistakes")} />;
  }
  if (route === "#/today") return <Workspace />;
  const planned = courses.find(({ id }) => id === selectedId);
  return planned
    ? <PlannedCourseWorkspace key={planned.id} course={planned} />
    : <Workspace />;
}

function PlannedCourseWorkspace({ course }: { course: AppCourse }) {
  const [learning, setLearning] = useState<Learning>();
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const route = useSyncExternalStore(subscribeToLocation, getRoute);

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

  if (!learning && route === "#/courses") return <Workspace />;
  if (learning) return <LearningContext.Provider value={learning}><Workspace course={course} learning={learning} /></LearningContext.Provider>;
  return (
    <main className="m-(--space-24) space-y-(--space-12)">
      <h1 className="text-lg font-semibold">{course.title}</h1>
      {loadError ? (
        <>
          <p role="alert" className="text-sm text-error">Не удалось открыть хранилище курса.</p>
          <Button type="button" onClick={() => { setLoadError(false); setAttempt((value) => value + 1); }}>Повторить</Button>
          <Button asChild variant="outline" className="ml-(--space-6)"><a href="#/courses">К курсам</a></Button>
        </>
      ) : <p role="status" className="text-sm text-muted">Загружаем курс…</p>}
    </main>
  );
}

function Workspace({ course, learning }: { course?: AppCourse; learning?: Learning }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarCollapsed);
  const mainRef = useRef<HTMLElement>(null);
  const narrow = useSyncExternalStore(subscribeToNarrowWindow, isNarrowWindow);
  const compact = narrow || sidebarCollapsed;
  const route = useSyncExternalStore(subscribeToLocation, getRoute);
  const [, section, entityId, scope] = route.split("/");
  const page = !section ? "welcome"
    : section === "diagnostics" ? "learning"
    : Object.hasOwn(pageTitles, section) ? section as keyof typeof pageTitles
    : "courses";
  const inLearningSubpage = learningSubpages.has(page);
  const inReviewSubpage = reviewSubpages.has(page);
  const needsCourse = page === "learning" || page === "review" || inLearningSubpage || inReviewSubpage;
  const snapshot = useSyncExternalStore(learning?.subscribe ?? subscribeEmpty, learning?.getSnapshot ?? getEmptySnapshot);
  const roadmapCourse = course?.plan ? {
    ...course, title: course.plan.title || course.title, description: course.plan.summary || course.description,
  } : course;
  const modules = learning?.getRoadmap() ?? [];
  const lessonsTotal = modules.reduce((count, module) => count + module.lessons.length, 0);
  const lessonsAccepted = modules.reduce((count, module) => count + module.completed, 0);
  const currentLesson = learning?.getNextLesson() ?? null;
  const currentModule = modules.find(({ lessons }) => lessons.some(({ id }) => id === currentLesson?.id)) ?? modules.at(-1);
  const nextExam = modules.find((module) => module.exam
    && (module.exam.status === "AVAILABLE" || module.exam.status === "FAILED")
    && (!currentLesson || module.order < (currentModule?.order ?? Infinity)));
  const nextLearningAction = nextExam ? { href: `#/exam/${nextExam.id}`, label: "К контрольной" }
    : currentLesson ? { href: `#/lesson/${currentLesson.id}`, label: "Продолжить урок" }
    : null;
  const topicById = (id: string) => modules.flatMap(({ lessons }) => lessons).find((topic) => topic.id === id);
  const selectedLesson = entityId ? topicById(entityId) : currentLesson;
  const reviewLesson = (page === "review" || page === "all-reviews") && entityId ? topicById(entityId) : undefined;
  const quizMistakesOnly = Boolean(reviewLesson) && scope === "mistakes";
  const quickReview = page === "review" && !entityId && scope === "quick";
  const reviewHeading = quickReview ? "Быстрое повторение" : quizMistakesOnly ? "Ошибки мини-теста" : page !== "welcome" ? pageTitles[page] : "";
  const [, setClockTick] = useState(0);
  const now = new Date();
  const queue = learning?.listDueCards(now) ?? [];
  const dueCards = queue.length;
  const today = `${dueCards} ${cardForms[cardCountFormatter.select(dueCards)]}`;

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

  const nextLessonId = currentLesson?.id;
  useEffect(() => {
    if (page === "lesson" && !entityId && nextLessonId) {
      window.location.replace(`#/lesson/${nextLessonId}`);
    }
  }, [page, entityId, nextLessonId]);

  useEffect(() => {
    window.scrollTo(0, 0);
    // Let route content mount first. Lesson content moves focus to its own
    // heading when the cached or generated article becomes available.
    const main = mainRef.current;
    if (main) {
      const heading = main.querySelector("h1");
      if (heading) heading.tabIndex = -1;
      (heading ?? main).focus({ preventScroll: true });
    }
  }, [route]);

  if (page === "welcome") {
    return <WelcomeScreen onStart={() => { window.location.hash = "#/courses"; }} />;
  }

  function toggleSidebar() {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    try {
      localStorage.setItem(sidebarKey, next ? "1" : "0");
    } catch {
      // The preference still applies for this session.
    }
  }

  const navLinkClassName = "sidebar-item sidebar-row nav-item relative rounded-full";
  const currentSection = inLearningSubpage ? "learning" : inReviewSubpage ? "review" : page;

  return (
    <div className="workspace grid min-h-dvh" data-sidebar-compact={compact}>
      <button type="button" className="workspace-skip" onClick={() => mainRef.current?.focus()}>
        К содержимому
      </button>
      <header className="workspace-rail sticky flex min-w-0 flex-col self-start">
        <div className="sidebar-head relative shrink-0">
          <a className="sidebar-item sidebar-row sidebar-brand" href="#/" aria-label="Kerno">
            <img className="brand-mark" src={appIcon} width={32} height={32} alt="" />
            <span className="sidebar-label">Kerno</span>
          </a>
          {!narrow && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="sidebar-item sidebar-toggle size-8 p-0 [&_svg]:size-4"
              onClick={toggleSidebar}
              aria-expanded={!sidebarCollapsed}
              aria-controls="app-sidebar"
              aria-label={sidebarCollapsed ? "Развернуть меню" : "Свернуть меню"}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
          )}
        </div>

        <div id="app-sidebar" className="flex min-h-0 flex-1 flex-col">
          <div className="sidebar-scroll min-h-0 flex-1 overflow-y-auto py-(--space-6)">
            {course && (
              <div className="sidebar-details sidebar-module" ref={(region) => { if (region) region.inert = compact; }}>
                <div>
                  <CurrentModule
                    courseTitle={course.title}
                    module={nextExam ?? currentModule}
                    action={nextLearningAction ?? { href: "#/roadmap", label: "Карта курса" }}
                  />
                </div>
              </div>
            )}
            <nav className="sidebar-navigation flex flex-col gap-1" aria-label="Основная навигация">
              {sections.map(({ id, href, Icon, iconColor }) => {
                const label = id === "review" ? "Повторение" : pageTitles[id];
                return (
                  <a
                    key={id}
                    className={`${navLinkClassName} ${id === "review" && dueCards > 0 ? "sidebar-review" : ""}`}
                    href={href}
                    aria-label={id === "review" ? `${label}: к повторению ${today}` : label}
                    aria-current={currentSection === id ? (page === id ? "page" : "location") : undefined}
                    data-glass-host={currentSection === id ? "" : undefined}
                  >
                    {currentSection === id && <GlassLayer material="tinted" pull={false} swell={false} />}
                    <Icon aria-hidden="true" className={`sidebar-glyph size-6 ${iconColor}`} />
                    <span className="sidebar-label">{label}</span>
                    {id === "review" && dueCards > 0 && (
                      <span className="review-count text-tertiary tabular-nums" aria-hidden="true">{dueCards}</span>
                    )}
                  </a>
                );
              })}
            </nav>
          </div>

          <div className="sidebar-footer">
            <ThemeToggle compact={compact} />
            <a className={navLinkClassName} href="#/settings" aria-label="Настройки" aria-current={page === "settings" ? "page" : undefined}
              data-glass-host={page === "settings" ? "" : undefined}>
              {page === "settings" && <GlassLayer material="tinted" pull={false} swell={false} />}
              <SettingsIcon aria-hidden="true" className="sidebar-glyph size-6" />
              <span className="sidebar-label">Настройки</span>
            </a>
          </div>
        </div>
      </header>

      <main
        key={page}
        ref={mainRef}
        tabIndex={-1}
        aria-label="Содержимое"
        className={`workspace-main workspace-view w-full min-w-0 px-(--space-12) py-(--space-24) lg:py-10 ${
          page === "lesson" ? "mx-auto max-w-[72rem] sm:px-(--space-24)" : page === "today" || page === "learning" || page === "courses" || page === "roadmap"
            ? "mx-auto max-w-[74rem] sm:px-(--space-24) lg:px-(--space-48)" : "mx-auto max-w-4xl sm:px-(--space-24) lg:px-(--space-48)"
        } ${page === "knowledge" ? "flex min-h-dvh flex-col" : ""}`}
      >
        {course && inLearningSubpage && (
          <a className="mb-(--space-12) inline-block text-sm text-primary underline-offset-4 hover:underline" href="#/learning">
            К обучению
          </a>
        )}
        {page !== "courses" && page !== "knowledge" && (page !== "lesson" || !course) && (
          <h1 className="page-title mb-(--space-24) wrap-break-word">{reviewHeading}</h1>
        )}
        {needsCourse && !course && (
          <section className="panel empty-section">
            {page === "review" || inReviewSubpage
              ? <Repeat aria-hidden="true" className="text-tertiary" />
              : <GraduationCap aria-hidden="true" className="text-primary" />}
            <h2>Сначала выбери курс</h2>
            <p>Открой курс из библиотеки или создай новый по своим материалам.</p>
            <Button asChild><a href="#/courses">К курсам</a></Button>
          </section>
        )}
        {course && (page === "review" || inReviewSubpage) && (
          <nav aria-label="Разделы повторения" className="mb-(--space-12) flex flex-wrap gap-(--space-6)">
            <Button asChild variant={page === "review" ? "default" : "outline"}>
              <a href="#/review" aria-current={page === "review" && !entityId && !quickReview ? "page" : undefined}>К повторению</a>
            </Button>
            <Button asChild variant={page === "all-reviews" ? "default" : "outline"}>
              <a href="#/all-reviews" aria-current={page === "all-reviews" && !entityId ? "page" : undefined}>Все карточки</a>
            </Button>
            <Button asChild variant={page === "stats" ? "default" : "outline"}>
              <a href="#/stats" aria-current={page === "stats" ? "page" : undefined}>Статистика</a>
            </Button>
          </nav>
        )}
        {page === "today" && <TodayPage />}
        {page === "courses" && <CoursesPage />}
        {page === "learning" && course && (
          <LearningPage
            course={course}
            lesson={currentLesson}
            module={nextExam ?? currentModule}
            examModule={nextExam}
            action={nextLearningAction}
            lessonsTotal={lessonsTotal}
            lessonsAccepted={lessonsAccepted}
            cardsDue={dueCards ? today : null}
          />
        )}
        {page === "roadmap" && roadmapCourse && <RoadmapPage course={roadmapCourse} modules={modules} action={nextLearningAction} />}
        {page === "lesson" && course && (selectedLesson
          ? <PlannedLessonPage key={selectedLesson.id} topic={selectedLesson} />
          : <section className="panel lesson-article space-y-(--space-12)">
              <h1 className="page-title">{entityId ? "Урок не найден" : "Все уроки пройдены"}</h1>
              <Button asChild variant="outline"><a href="#/roadmap">К карте курса</a></Button>
            </section>)}
        {page === "exam" && course && <ModuleExam key={entityId} module={modules.find(({ id }) => id === entityId)} planned />}
        {page === "review" && course && (entityId && !reviewLesson
          ? <a href="#/review" className="text-sm text-primary underline">Урок не найден. Все карточки курса</a>
          : <FlashcardReviewPage key={route}
              queue={reviewLesson ? queue.filter(({ lessonId, sourceType }) => lessonId === reviewLesson.id
                && (!quizMistakesOnly || sourceType === "QUIZ_MISTAKE")) : queue}
              lesson={reviewLesson}
              mistakesOnly={quizMistakesOnly}
              quick={quickReview}
            />)}
        {page === "all-reviews" && course && (entityId && !reviewLesson
          ? <a href="#/all-reviews" className="text-sm text-primary underline">Урок не найден. Все карточки курса</a>
          : <AllReviews key={route} now={now} mistakeLesson={quizMistakesOnly ? reviewLesson : undefined} />)}
        {page === "stats" && course && <ReviewStats now={now} />}
        {page === "settings" && <Settings key={entityId ?? "settings"} courseSetup={entityId === "course-setup"} />}
        {page === "knowledge" && (
          <KnowledgeBase key={course?.id ?? "library"} courseId={course?.id} />
        )}
      </main>
    </div>
  );
}

// Keep browser drop handling disabled even while a course or the app is loading.
for (const type of ["dragover", "drop"]) {
  window.addEventListener(type, (event) => event.preventDefault(), { capture: true });
}

const root = createRoot(document.getElementById("root")!);

function StorageRecovery() {
  const route = useSyncExternalStore(subscribeToLocation, getRoute);
  if (route === "#/demo" || route === "#/demo/review" || route === "#/demo/review/mistakes") {
    return <DemoPage memoryOnly review={route !== "#/demo"} mistakesOnly={route.endsWith("/mistakes")} />;
  }
  return (
    <main className="m-(--space-24) space-y-(--space-12)">
      <h1 className="page-title flex items-center gap-(--space-12)">
        <img className="brand-mark" src={appIcon} width={32} height={32} alt="" />
        Kerno
      </h1>
      <p role="alert">Не удалось открыть хранилище обучения. База не была сброшена.</p>
      <p className="text-sm text-muted">Можно повторить попытку или открыть демоурок без сохранения прогресса.</p>
      <div className="flex flex-wrap gap-(--space-6)">
        <Button type="button" onClick={() => { void start(); }}>Повторить</Button>
        <Button asChild variant="outline"><a href="#/demo">Открыть демоурок</a></Button>
      </div>
    </main>
  );
}

async function start() {
  root.render(
    <p role="status" className="m-(--space-24) flex items-center gap-(--space-12) text-sm text-muted">
      <img className="brand-mark" src={appIcon} width={32} height={32} alt="" />
      Загружаем прогресс…
    </p>,
  );
  try {
    if (isTauri()) await invoke("initialize_storage");
    await initializeCourses((course) => openPlannedLearning(course, course.plan));
    root.render(<App />);
  } catch (error) {
    console.error("Kerno learning initialization failed", error);
    root.render(<StorageRecovery />);
  }
}

void start();
