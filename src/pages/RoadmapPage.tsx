import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import type { CourseInfo, LessonStatus, RoadmapModule } from "@/providers/types";

const lessonLabels: Record<LessonStatus, string> = {
  AVAILABLE: "Доступен",
  COMPLETED: "Пройден",
  SKIPPED_BY_DIAGNOSTIC: "Пропущен по диагностике",
};

const examLabels = {
  LOCKED: "Заверши уроки модуля, чтобы открыть контрольную",
  AVAILABLE: "Открыть контрольную",
  FAILED: "Открыть результат и пересдачу",
  PASSED: "Посмотреть результат",
};

export function RoadmapPage({ course, modules }: { course: CourseInfo; modules: RoadmapModule[] }): ReactElement {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">{course.title}</h2>
        <p className="mt-1 text-sm text-muted">{course.description}</p>
      </div>
      {modules.length === 0 && <p className="text-sm text-muted">В этом курсе пока нет тем уроков.</p>}
      {modules.map(({ id, order, title, description, lessons, completed, exam }) => (
        <section key={id} className="panel space-y-3" aria-labelledby={id}>
          <p className="text-sm text-primary">Модуль {order} · {completed} из {lessons.length}</p>
          <h3 id={id} className="text-lg font-semibold">{title}</h3>
          <p className="text-sm text-muted">{description}</p>
          <ol className="divide-y divide-line">
            {lessons.map((lesson) => (
              <li key={lesson.id} className="py-2.5 text-sm">
                <a href={`#/lesson/${lesson.id}`} className="font-semibold text-primary underline-offset-4 hover:underline">
                  {lesson.title}
                </a>
                <span className={`ml-2 text-xs ${lesson.status === "AVAILABLE" ? "text-muted" : "text-library"}`}>
                  {lessonLabels[lesson.status]}
                </span>
                <p className="mt-0.5 text-muted">{lesson.summary}</p>
              </li>
            ))}
          </ol>
          {exam && <div className="flex flex-wrap items-center gap-2">
            {exam.status === "LOCKED" ? (
              <p className="text-sm text-muted">{examLabels.LOCKED}</p>
            ) : (
              <Button asChild variant="outline">
                <a href={`#/exam/${id}`}>{examLabels[exam.status]}</a>
              </Button>
            )}
            {exam.bestScore !== null && <p className="text-sm text-muted">Лучший балл · {exam.bestScore}%</p>}
          </div>}
        </section>
      ))}
    </div>
  );
}
