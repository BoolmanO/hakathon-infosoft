import BookOpen from "lucide-react/icons/book-open";
import CalendarDays from "lucide-react/icons/calendar-days";
import FolderOpen from "lucide-react/icons/folder-open";
import GraduationCap from "lucide-react/icons/graduation-cap";
import ListChecks from "lucide-react/icons/list-checks";
import Layers from "lucide-react/icons/layers";
import Map from "lucide-react/icons/map";
import Repeat from "lucide-react/icons/repeat";
import SettingsIcon from "lucide-react/icons/settings";
import PanelLeftClose from "lucide-react/icons/panel-left-close";
import PanelLeftOpen from "lucide-react/icons/panel-left-open";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { CurrentModule } from "@/components/CurrentModule";
import { KnowledgeBase } from "@/components/KnowledgeBase";
import { ThemeToggle } from "@/components/ThemeToggle";
import { CoursesPage } from "@/pages/CoursesPage";
import { DiagnosticsPage } from "@/pages/DiagnosticsPage";
import { FlashcardReviewPage } from "@/pages/FlashcardReview";
import { LearningPage } from "@/pages/LearningPage";
import { LessonPage } from "@/pages/LessonPage";
import { ModuleExam } from "@/pages/ModuleExam";
import { LearningContext, openLearning, useLearning } from "@/providers/learning";
import { getCourses, getSelectedCourseId, subscribeCourses } from "@/providers/courses";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { RoadmapPage } from "@/pages/RoadmapPage";
import { PlanRoadmap } from "@/pages/PlanRoadmap";
import { Settings } from "@/pages/Settings";
import "./styles.css";

const sections = [
  { id: "courses", href: "#/courses", label: "Курсы", Icon: Layers, iconColor: "text-primary" },
  { id: "learning", href: "#/learning", label: "Обучение", Icon: GraduationCap, iconColor: "text-primary" },
  { id: "roadmap", href: "#/roadmap", label: "Курс", Icon: Map, iconColor: "text-library" },
  { id: "lesson", href: "#/lesson", label: "Урок", Icon: BookOpen, iconColor: "text-lesson" },
  { id: "review", href: "#/review", label: "Повторение", Icon: Repeat, iconColor: "text-review" },
  { id: "diagnostics", href: "#/diagnostics", label: "Диагностика", Icon: ListChecks, iconColor: "text-primary" },
] as const;

const SIDEBAR_KEY = "kerno.sidebar.collapsed";

/** Свёрнуто ли меню: выбор запоминается между запусками. */
function readSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === "1";
  } catch {
    return false;
  }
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
  const learning = useLearning();
  const [collapsed, setCollapsed] = useState(readSidebarCollapsed);
  const route = useSyncExternalStore(subscribeToLocation, getRoute);
  const [, section, entityId] = route.split("/");
  const page = section === "knowledge" || section === "settings" || section === "exam" || section === "courses"
    ? section
    : sections.find(({ id }) => id === section)?.id ?? "courses";
  const snapshot = useSyncExternalStore(learning.subscribe, learning.getSnapshot);
  // Выбранный в реестре курс может быть не встроенным: у него пока только план ИИ.
  const appCourses = useSyncExternalStore(subscribeCourses, getCourses);
  const selectedCourseId = useSyncExternalStore(subscribeCourses, getSelectedCourseId);
  const selectedCourse = appCourses.find(({ id }) => id === selectedCourseId);
  const usingPlanCourse = Boolean(selectedCourse && !selectedCourse.builtin);
  const plan = selectedCourse?.plan;
  const course = usingPlanCourse && selectedCourse
    ? { id: selectedCourse.id, title: selectedCourse.title, description: selectedCourse.description }
    : learning.getCourse();
  const modules = usingPlanCourse ? [] : learning.getRoadmap();
  const currentLesson = learning.getCurrentLesson();
  const currentModule = modules.find((module) => module.id === currentLesson?.moduleId) ?? modules.at(-1);
  const selectedLesson = page === "lesson" && entityId
    ? modules.some(({ lessons }) => lessons.some(({ id }) => id === entityId))
      ? learning.getLesson(entityId) : null
    : currentLesson;
  const [, setClockTick] = useState(0);
  const now = new Date();
  const queue = learning.listDueCards(now);
  const dueCards = queue.length;
  const today = `${dueCards} ${cardForms[cardCountFormatter.select(dueCards)]}`;
  const pageTitle = page === "courses" ? "Курсы"
    : page === "review" ? "Карточки повторения"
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

  /** Свернуть или развернуть меню; выбор запоминается. */
  function toggleSidebar() {
    setCollapsed((wasCollapsed) => {
      const next = !wasCollapsed;
      try {
        localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0");
      } catch {
        // Выбор всё равно действует до конца сессии.
      }
      return next;
    });
  }

  // Свёрнутое меню: только значки, и они крупнее, чем в раскрытом.
  const iconSize = collapsed ? "size-6" : "size-5";
  const rowClass = cn(
    "relative flex rounded-lg text-sm text-muted transition-colors hover:bg-fill hover:text-ink",
    collapsed ? "min-h-11 flex-col items-center justify-center gap-0.5 px-1 py-1" : "min-h-10 items-center gap-3 px-3",
    "aria-[current=page]:bg-primary-soft aria-[current=page]:font-semibold aria-[current=page]:text-primary",
  );

  return (
    <div
      className={cn(
        "grid min-h-dvh transition-[grid-template-columns] duration-200 ease-out",
        collapsed
          ? "grid-cols-[4.75rem_minmax(0,1fr)]"
          : "grid-cols-[4.75rem_minmax(0,1fr)] sm:grid-cols-[17rem_minmax(0,1fr)]",
      )}
    >
      <header className="sticky top-0 flex h-dvh flex-col self-start border-r border-line bg-surface px-2 py-3">
        <div className={cn("flex shrink-0 items-center", collapsed ? "flex-col gap-1" : "justify-between")}>
          <a
            className="flex min-h-9 items-center justify-center rounded-md text-lg font-semibold tracking-tight text-primary sm:justify-start sm:px-1"
            href="#/"
          >
            <span className={cn("text-xl", collapsed || "sm:hidden")}>K</span>
            <span className={cn("hidden text-lg sm:block", collapsed && "sm:hidden")}>Kerno</span>
          </a>
          <button
            type="button"
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-fill hover:text-ink"
            onClick={toggleSidebar}
            aria-expanded={!collapsed}
            aria-controls="app-sidebar"
            aria-label={collapsed ? "Развернуть меню" : "Свернуть меню"}
            title={collapsed ? "Развернуть меню" : "Свернуть меню"}
          >
            {collapsed
              ? <PanelLeftOpen aria-hidden="true" className="size-5" />
              : <PanelLeftClose aria-hidden="true" className="size-5" />}
          </button>
        </div>

        <div id="app-sidebar" className="mt-2 min-h-0 flex-1 overflow-y-auto">
          <nav className="flex flex-col gap-0.5" aria-label="Основная навигация">
            {!collapsed && currentModule && <CurrentModule module={currentModule} />}
            {sections.map(({ id, href, label, Icon, iconColor }) => (
              <a key={id} className={rowClass}
                href={id === "lesson" && currentLesson ? `#/lesson/${currentLesson.id}` : href}
                aria-current={page === id || (id === "roadmap" && page === "exam") ? "page" : undefined}
                title={collapsed ? label : undefined}
              >
                <Icon aria-hidden="true" className={cn("shrink-0", iconSize, iconColor)} />
                <span className={cn("truncate", collapsed ? "sr-only" : "hidden sm:block")}>{label}</span>
              </a>
            ))}
          </nav>

          <div className="mt-2 border-t border-line pt-2">
            <a
              className={cn(rowClass, page === "knowledge" || collapsed ? "" : "sm:hidden")}
              href="#/knowledge"
              aria-current={page === "knowledge" ? "page" : undefined}
              title={collapsed ? "База знаний" : undefined}
            >
              <FolderOpen aria-hidden="true" className={cn("shrink-0 text-library", iconSize)} />
              <span className={cn("truncate", collapsed ? "sr-only" : "hidden sm:block")}>База знаний</span>
            </a>
            {page !== "knowledge" && !collapsed && (
              <div className="hidden sm:block">
                <KnowledgeBase compact />
              </div>
            )}
          </div>
        </div>

        <div className="mt-2 shrink-0 space-y-0.5 border-t border-line pt-2">
          <a
            className={rowClass}
            href="#/review"
            aria-label={`Сегодня к повторению: ${today}`}
            title={collapsed ? `Сегодня к повторению: ${today}` : undefined}
          >
            <CalendarDays aria-hidden="true" className={cn("shrink-0 text-review", iconSize)} />
            {collapsed && (
              <span aria-hidden="true" className="absolute -top-0.5 right-0 rounded-full bg-review-soft px-1 text-[0.6rem] font-semibold text-review tabular-nums">
                {dueCards}
              </span>
            )}
            <span className={cn("min-w-0 leading-tight", collapsed ? "sr-only" : "hidden sm:block")}>
              <span className="block truncate text-xs">Сегодня</span>
              <span className="block truncate text-xs font-semibold text-review tabular-nums">{today}</span>
            </span>
          </a>
          <ThemeToggle
            className={cn(
              rowClass,
              "w-full",
              !collapsed && "justify-start",
              "data-[state=on]:bg-transparent data-[state=on]:text-muted",
            )}
            compact={collapsed}
            iconClassName={iconSize}
          />
          <a
            className={rowClass}
            href="#/settings"
            aria-current={page === "settings" ? "page" : undefined}
            title={collapsed ? "Настройки" : undefined}
          >
            <SettingsIcon aria-hidden="true" className={cn("shrink-0", iconSize)} />
            <span className={cn("truncate", collapsed ? "sr-only" : "hidden sm:block")}>Настройки</span>
          </a>
        </div>
      </header>

      <main className="mx-auto w-full min-w-0 max-w-4xl px-4 py-5 sm:px-6 lg:px-8">
        {page !== "courses" && <h1 className="page-title mb-5 wrap-break-word">{pageTitle}</h1>}
        {page === "courses" && <CoursesPage />}
        {page === "learning" && <LearningPage course={course} lesson={usingPlanCourse ? null : currentLesson} modules={usingPlanCourse ? [] : modules} hasContent={!usingPlanCourse} />}
        {page === "roadmap" && (usingPlanCourse && plan
          ? <PlanRoadmap course={course} plan={plan} />
          : usingPlanCourse
            ? <p className="text-sm text-muted">У этого курса пока есть только описание: откройте карточку курса, чтобы посмотреть состав.</p>
            : <RoadmapPage course={course} modules={modules} />)}
        {page === "lesson" && (selectedLesson
          ? <LessonPage key={selectedLesson.id} lesson={selectedLesson} />
          : <a className="text-primary underline underline-offset-4" href="#/roadmap">
              {entityId ? "Урок не найден. К курсу" : "Все уроки пройдены. К курсу"}
            </a>)}
        {page === "exam" && <ModuleExam key={entityId} module={modules.find(({ id }) => id === entityId)} />}
        {page === "review" && <FlashcardReviewPage queue={queue} />}
        {page === "diagnostics" && <DiagnosticsPage />}
        {page === "settings" && <Settings />}
        {page === "knowledge" && (
          <div className="panel"><KnowledgeBase /></div>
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
    root.render(<LearningContext.Provider value={learning}><App /></LearningContext.Provider>);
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
