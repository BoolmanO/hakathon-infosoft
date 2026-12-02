import ArrowRight from "lucide-react/icons/arrow-right";
import Check from "lucide-react/icons/check";
import ChevronRight from "lucide-react/icons/chevron-right";
import Repeat from "lucide-react/icons/repeat";
import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { CourseInfo, LearningAction, LessonTopic, RoadmapModule } from "@/providers/types";

export function LearningPage({
  course, lesson, module, examModule, action, lessonsTotal, lessonsAccepted, cardsDue,
}: {
  course: CourseInfo;
  lesson: LessonTopic | null;
  module?: RoadmapModule;
  examModule?: RoadmapModule;
  action: LearningAction | null;
  lessonsTotal: number;
  lessonsAccepted: number;
  cardsDue: string | null;
}): ReactElement {
  const title = examModule ? `Контрольная · ${examModule.title}`
    : lesson?.title ?? (lessonsTotal ? "Все уроки пройдены" : "В курсе пока нет тем уроков");
  const progress = lessonsTotal ? Math.round(100 * lessonsAccepted / lessonsTotal) : 0;

  return (
    <div className="@container space-y-(--space-12)">
      <section className="panel border-primary-line bg-primary-soft" aria-labelledby="next-lesson">
        <p className="text-sm font-medium text-primary wrap-anywhere">{course.title}</p>
        <h2 id="next-lesson" className="mt-(--space-6) text-xl font-semibold tracking-tight wrap-anywhere">{title}</h2>
        {!examModule && lesson?.summary && (
          <p className="mt-(--space-6) text-sm leading-relaxed text-muted wrap-anywhere">{lesson.summary}</p>
        )}
        <div className="mt-(--space-12) flex flex-wrap gap-(--space-6)">
          {action && (
            <Button asChild>
              <a href={action.href}><span>{action.label}</span><ArrowRight aria-hidden="true" /></a>
            </Button>
          )}
          <Button asChild variant={action ? "outline" : "default"}><a href="#/roadmap">Карта курса</a></Button>
        </div>
      </section>

      <div className={`grid gap-(--space-12) ${lessonsTotal ? "@min-[24rem]:grid-cols-2" : ""}`}>
        {lessonsTotal > 0 && (
          <section className="panel min-w-0" aria-labelledby="course-progress">
            <h2 id="course-progress" className="text-sm font-semibold">Прогресс курса</h2>
            <p className="mt-(--space-6) text-lg font-semibold tabular-nums">{progress}%</p>
            <Progress className="mt-(--space-6)" value={progress} aria-labelledby="course-progress"
              aria-valuetext={`Зачтено ${lessonsAccepted} из ${lessonsTotal} уроков`} />
            <p className="mt-(--space-6) text-xs text-muted">Зачтено {lessonsAccepted} из {lessonsTotal} уроков</p>
          </section>
        )}

        <section className="panel min-w-0 border-tertiary-line bg-tertiary-soft" aria-labelledby="learning-review">
          <h2 id="learning-review" className="flex items-center gap-(--space-6) text-sm font-semibold">
            <Repeat className="size-4 shrink-0 text-tertiary" aria-hidden="true" />
            Повторение
          </h2>
          <p className="mt-(--space-6) text-sm text-muted">
            {cardsDue ? `${cardsDue} к повторению` : "На сегодня карточек нет"}
          </p>
          <a className="mt-(--space-6) inline-flex items-center gap-(--space-6) text-sm font-medium text-tertiary underline-offset-4 hover:underline" href="#/review">
            <span>{cardsDue ? "Начать повторение" : "Открыть карточки"}</span>
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </a>
        </section>
      </div>

      {module && module.lessons.length > 0 && (
        <section className="panel" aria-labelledby="learning-module">
          <p className="text-xs font-medium text-muted">Темы модуля</p>
          <h2 id="learning-module" className="mt-(--space-3) font-semibold wrap-anywhere">{module.title}</h2>
          <ul className="mt-(--space-6) divide-y divide-line">
            {module.lessons.map(({ id, title, status }) => {
              const next = !examModule && lesson?.id === id;
              const label = next ? "Следующий урок"
                : status === "COMPLETED" ? "Пройден" : status === "SKIPPED_BY_DIAGNOSTIC" ? "Зачтён диагностикой" : null;
              const Icon = status === "AVAILABLE" ? ChevronRight : Check;
              return (
                <li key={id}>
                  <a
                    className={`flex min-w-0 items-center justify-between gap-(--space-6) rounded-8 p-(--space-6) text-sm underline-offset-4 hover:bg-fill ${next ? "font-medium text-primary" : ""}`}
                    href={`#/lesson/${id}`}
                  >
                    <span className="min-w-0 wrap-anywhere">
                      {title}
                      {label && <span className="block text-xs text-muted">{label}</span>}
                    </span>
                    <Icon className={`size-4 shrink-0 ${status === "AVAILABLE" ? "text-primary" : "text-secondary"}`} aria-hidden="true" />
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
