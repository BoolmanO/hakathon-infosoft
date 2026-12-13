import Check from "lucide-react/icons/check";
import Lock from "lucide-react/icons/lock";
import type { ReactElement } from "react";
import { cn } from "@/lib/utils";
import type { CoursePlan } from "@/lib/llm";
import type { CourseInfo, RoadmapModule } from "@/providers/types";

export type TreeState = "done" | "open" | "locked";

export type TreeLeaf = {
  id: string;
  title: string;
  state: TreeState;
  href?: string;
};

export type TreeChapter = {
  id: string;
  order: number;
  title: string;
  lessons: TreeLeaf[];
  exam: TreeLeaf;
  completed: number;
  progress: number;
  locked: boolean;
  cleared: boolean;
};

/*
 * Геометрия древа.
 *
 * Одно полотно фиксированной ширины, все узлы позиционируются в пикселях.
 * Проводка собрана только из вертикалей ствола и горизонталей веток, поэтому
 * линии всегда прямые и точно упираются в края узлов.
 *
 * Сверху овал главы. Из него вниз идёт ствол. Карточки уроков стоят попеременно
 * слева и справа от ствола, к каждой ведёт короткая горизонтальная ветка. Под
 * последней карточкой ствол входит в узел контрольной, а из него тянется вниз —
 * к овалу следующей главы.
 */
const W = 640;
const SPINE = W / 2;

const OVAL_W = 272;
const OVAL_H = 64;

const ROW_START = 132;
const ROW_H = 78;

const CARD_W = 212;
const CARD_H = 52;
const GAP = 26;

const EXAM_W = 172;
const EXAM_H = 46;
const EXAM_GAP = 74;
const BOTTOM = 36;

function rowY(index: number): number {
  return ROW_START + index * ROW_H;
}

function isLeft(index: number): boolean {
  return index % 2 === 0;
}

/** Левый край карточки: она стоит в стороне от ствола. */
function cardLeft(index: number): number {
  return isLeft(index) ? SPINE - GAP - CARD_W : SPINE + GAP;
}

/** Ближний к стволу край карточки — сюда приходит ветка. */
function cardEdge(index: number): number {
  return isLeft(index) ? cardLeft(index) + CARD_W : cardLeft(index);
}

function examTop(count: number): number {
  return rowY(Math.max(count, 1) - 1) + EXAM_GAP;
}

function chapterHeight(count: number): number {
  return examTop(count) + EXAM_H + BOTTOM;
}

const wireByState: Record<TreeState, string> = {
  done: "stroke-secondary-line",
  open: "stroke-primary-line",
  locked: "stroke-control-line",
};

const cardByState: Record<TreeState, string> = {
  done: "border-secondary-line bg-secondary-soft text-secondary",
  open: "border-primary-line bg-primary-soft text-primary",
  locked: "border-dashed border-control-line bg-fill text-muted",
};

/** Прямой отрезок проводки: строго горизонталь или вертикаль. */
function Wire({
  x1,
  y1,
  x2,
  y2,
  state,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  state: TreeState;
}): ReactElement {
  return (
    <line
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      strokeWidth={2}
      strokeLinecap="butt"
      strokeDasharray={state === "locked" ? "5 5" : undefined}
      className={wireByState[state]}
    />
  );
}

function StateIcon({ state }: { state: TreeState }): ReactElement {
  if (state === "done") return <Check aria-hidden="true" className="size-3.5 shrink-0" />;
  if (state === "locked") return <Lock aria-hidden="true" className="size-3.5 shrink-0" />;
  return <span aria-hidden="true" className="size-1.5 shrink-0 rounded-4 bg-primary" />;
}

function LessonCard({ leaf, index }: { leaf: TreeLeaf; index: number }): ReactElement {
  const className = cn(
    "tree-node absolute flex items-center gap-(--space-6) rounded-8 border px-(--space-12) transition-colors",
    cardByState[leaf.state],
  );
  const style = {
    left: cardLeft(index),
    top: rowY(index) - CARD_H / 2,
    width: CARD_W,
    height: CARD_H,
  };
  const body = (
    <>
      <StateIcon state={leaf.state} />
      <span className="line-clamp-2 text-left text-[0.72rem] leading-snug font-medium">{leaf.title}</span>
    </>
  );

  if (leaf.href && leaf.state !== "locked") {
    return (
      <a
        className={cn(className, "hover:brightness-[0.98] focus-visible:underline focus-visible:underline-offset-4")}
        style={style}
        href={leaf.href}
      >
        {body}
      </a>
    );
  }

  return (
    <span
      className={className}
      style={style}
      aria-disabled={leaf.state === "locked" || undefined}
    >
      {body}
    </span>
  );
}

function ChapterTree({ chapter, isLast }: { chapter: TreeChapter; isLast: boolean }): ReactElement {
  const count = chapter.lessons.length;
  const height = chapterHeight(count);
  const examY = examTop(count);
  const chapterState: TreeState = chapter.cleared ? "done" : chapter.locked ? "locked" : "open";
  const examState = chapter.exam.state;

  const examClass = cn(
    "tree-node absolute flex items-center justify-center gap-(--space-6) rounded-16 border-2 px-(--space-12) text-[0.72rem] font-semibold transition-colors",
    cardByState[examState],
  );
  const examStyle = {
    left: SPINE - EXAM_W / 2,
    top: examY,
    width: EXAM_W,
    height: EXAM_H,
  };
  const examBody = (
    <>
      <StateIcon state={examState} />
      <span className="whitespace-nowrap">Контрольная</span>
    </>
  );

  return (
    <section
      className="relative shrink-0"
      style={{ width: W, height }}
      aria-labelledby={`chapter-${chapter.id}`}
    >
      <svg aria-hidden="true" className="absolute inset-0" width={W} height={height} viewBox={`0 0 ${W} ${height}`}>
        {/* Ствол: от овала до узла контрольной. */}
        <Wire x1={SPINE} y1={OVAL_H} x2={SPINE} y2={examY} state={chapterState} />

        {/* Ветки: горизонталь от ствола к ближнему краю карточки. */}
        {chapter.lessons.map((leaf, index) => (
          <Wire
            key={`branch-${leaf.id}`}
            x1={SPINE}
            y1={rowY(index)}
            x2={cardEdge(index)}
            y2={rowY(index)}
            state={leaf.state}
          />
        ))}

        {/* Ствол из контрольной к следующей главе. */}
        {!isLast && <Wire x1={SPINE} y1={examY + EXAM_H} x2={SPINE} y2={height} state={chapterState} />}
      </svg>

      {/* Овал главы. */}
      <div
        className={cn(
          "absolute flex flex-col items-center justify-center rounded-full border-2 px-(--space-12) text-center",
          chapter.cleared
            ? "border-secondary-line bg-secondary-soft text-secondary"
            : chapter.locked
              ? "border-dashed border-control-line bg-fill text-muted"
              : "border-primary-line bg-primary-soft text-primary",
        )}
        style={{ left: SPINE - OVAL_W / 2, top: 0, width: OVAL_W, height: OVAL_H }}
      >
        <span
          id={`chapter-${chapter.id}`}
          className="text-[0.58rem] font-semibold tracking-[0.16em] uppercase"
        >
          Модуль {chapter.order}
        </span>
        <span className="line-clamp-1 w-full text-sm leading-tight font-semibold">{chapter.title}</span>
        <span className="text-[0.58rem] tabular-nums opacity-70">
          {chapter.completed} из {count} · {chapter.progress}%
        </span>
      </div>

      {chapter.lessons.map((leaf, index) => (
        <LessonCard key={leaf.id} leaf={leaf} index={index} />
      ))}

      {chapter.exam.href && examState !== "locked" ? (
        <a
          className={cn(examClass, "hover:brightness-[0.98] focus-visible:underline focus-visible:underline-offset-4")}
          style={examStyle}
          href={chapter.exam.href}
          aria-label={chapter.exam.title}
        >
          {examBody}
        </a>
      ) : (
        <span
          className={examClass}
          style={examStyle}
          aria-disabled={examState === "locked" || undefined}
          aria-label={chapter.exam.title}
        >
          {examBody}
        </span>
      )}
    </section>
  );
}

function CompactChapter({ chapter, currentHref }: { chapter: TreeChapter; currentHref?: string }) {
  return (
    <li className="panel space-y-(--space-12)">
      <div>
        <h3 className="text-lg leading-tight">{chapter.title}</h3>
        <p className="mt-(--space-3) text-xs text-muted">
          Модуль {chapter.order} · уроки {chapter.completed} из {chapter.lessons.length}
        </p>
      </div>
      <ul className="space-y-(--space-6) border-l border-line pl-(--space-6)">
        {[...chapter.lessons, chapter.exam].map((leaf) => {
          const exam = leaf === chapter.exam;
          const label = exam ? "Контрольная" : leaf.title;
          const stateLabel = leaf.state === "done" ? "Пройдено" : leaf.state === "locked" ? "Закрыто" : "Доступно";
          const next = Boolean(currentHref && leaf.href === currentHref && leaf.state !== "locked");
          const content = <>
            <StateIcon state={leaf.state} />
            <span className="wrap-anywhere">
              {label}
              {next && <span className="block text-xs font-medium">Следующий шаг</span>}
              {exam && leaf.state === "locked" && <span className="block text-xs text-muted">{leaf.title}</span>}
            </span>
          </>;
          const className = cn(
            "tree-node flex min-h-9 items-center gap-(--space-6) rounded-8 border px-(--space-6) py-(--space-6) text-sm",
            cardByState[leaf.state],
          );
          return (
            <li key={leaf.id}>
              {leaf.href && leaf.state !== "locked" ? (
                <a className={className} href={leaf.href} aria-current={next ? "step" : undefined}
                  aria-label={`${label}. ${next ? "Следующий шаг" : stateLabel}`}>{content}</a>
              ) : (
                <span className={className} aria-disabled="true">
                  {content}{!exam && <span className="sr-only">. {stateLabel}</span>}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </li>
  );
}

export function SkillTree({ chapters, mode = "auto", currentHref }: {
  chapters: TreeChapter[];
  mode?: "auto" | "list";
  currentHref?: string;
}): ReactElement {
  if (chapters.length === 0) {
    return <p className="text-sm text-muted">В курсе пока нет модулей.</p>;
  }

  return (
    <div className="skill-tree space-y-(--space-12)" data-tree-mode={mode}>
      <ul className="flex flex-wrap items-center gap-x-(--space-12) gap-y-(--space-3) text-xs text-muted">
        <li className="flex items-center gap-(--space-6)">
          <span aria-hidden="true" className="size-2.5 rounded-full border border-secondary-line bg-secondary-soft" />
          пройдено
        </li>
        <li className="flex items-center gap-(--space-6)">
          <span aria-hidden="true" className="size-2.5 rounded-full border border-primary-line bg-primary-soft" />
          доступно
        </li>
        <li className="flex items-center gap-(--space-6)">
          <span aria-hidden="true" className="size-2.5 rounded-full border border-dashed border-control-line bg-fill" />
          закрыто
        </li>
      </ul>

      <ol className="skill-tree-compact space-y-(--space-12)" aria-label="Модули курса">
        {chapters.map((chapter) => <CompactChapter key={chapter.id} chapter={chapter} currentHref={currentHref} />)}
      </ol>
      {mode === "auto" && <div className="skill-tree-diagram">
        <div className="mx-auto w-max">
          {chapters.map((chapter, index) => (
            <ChapterTree key={chapter.id} chapter={chapter} isLast={index === chapters.length - 1} />
          ))}
        </div>
      </div>}
    </div>
  );
}

/** Древо встроенного курса: статусы приходят из провайдера обучения. */
export function roadmapToChapters(modules: RoadmapModule[]): TreeChapter[] {
  return modules.map((module) => {
    const cleared = Boolean(
      module.exam && module.exam.status === "PASSED" && module.completed === module.lessons.length,
    );
    return {
      id: module.id,
      order: module.order,
      title: module.title,
      completed: module.completed,
      progress: module.progress,
      locked: false,
      cleared,
      lessons: module.lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        href: `#/lesson/${lesson.id}`,
        state: lesson.status === "AVAILABLE" ? "open" : "done",
      })),
      exam: {
        id: module.exam?.id ?? `${module.id}-exam`,
        title: module.exam
          ? module.exam.status === "LOCKED"
            ? "Контрольная откроется, когда все уроки модуля будут пройдены"
            : `Контрольная · проходной балл ${module.exam.passingPercent}%`
          : "Контрольная появится позже",
        href: module.exam ? `#/exam/${module.id}` : undefined,
        state: !module.exam
          ? "locked"
          : module.exam.status === "LOCKED"
            ? "locked"
            : module.exam.status === "PASSED"
              ? "done"
              : "open",
      },
    };
  });
}

/** Древо курса, собранного ИИ: уроков ещё нет, поэтому ветки закрыты. */
export function planToChapters(course: CourseInfo, plan: CoursePlan): TreeChapter[] {
  return plan.modules.map((module, index) => ({
    id: `${course.id}-chapter-${index + 1}`,
    order: index + 1,
    title: module.title,
    completed: 0,
    progress: 0,
    locked: index > 0,
    cleared: false,
    lessons: module.lessons.map((lesson, lessonIndex) => ({
      id: `${course.id}-${index + 1}-${lessonIndex + 1}`,
      title: lesson.title,
      state: index === 0 && lessonIndex === 0 ? "open" : "locked",
    })),
    exam: {
      id: `${course.id}-exam-${index + 1}`,
      title: "Контрольная появится, когда для курса создадут задания",
      state: "locked",
    },
  }));
}
