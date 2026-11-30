import type { ReactElement } from "react";
import type { CoursePlan } from "@/lib/llm";
import type { CourseInfo } from "@/providers/types";

function moduleWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "модуль";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "модуля";
  return "модулей";
}

/**
 * Дорожная карта для курса, собранного ИИ.
 *
 * Уроков с заданиями у такого курса ещё нет — движок обучения умеет работать
 * только со встроенным курсом, поэтому здесь показывается сам план: модули и
 * темы уроков без перехода на страницу урока.
 */
export function PlanRoadmap({
  course,
  plan,
}: {
  course: CourseInfo;
  plan: CoursePlan;
}): ReactElement {
  const lessons = plan.modules.reduce((total, module) => total + module.lessons.length, 0);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">{plan.title || course.title}</h2>
        <p className="mt-1 text-sm text-muted">{plan.summary || course.description}</p>
        <p className="mt-2 text-sm text-primary">
          {plan.modules.length} {moduleWord(plan.modules.length)} · {lessons} уроков · план от ИИ
        </p>
      </div>

      {plan.modules.map((module, index) => (
        <section key={`${module.title}-${index}`} className="panel space-y-3">
          <p className="text-sm text-primary">Модуль {index + 1} · {module.lessons.length} уроков</p>
          <h3 className="text-lg font-semibold">{module.title}</h3>
          <p className="text-sm text-muted">{module.description}</p>
          <ol className="divide-y divide-line">
            {module.lessons.map((lesson, lessonIndex) => (
              <li key={`${lesson.title}-${lessonIndex}`} className="py-2.5 text-sm">
                <span className="font-semibold">{lesson.title}</span>
                {lesson.summary && <p className="mt-0.5 text-muted">{lesson.summary}</p>}
              </li>
            ))}
          </ol>
        </section>
      ))}

      <p className="text-xs text-muted">
        Уроки и задания для этого курса ещё не созданы: сейчас их можно пройти только у встроенного курса.
      </p>
    </div>
  );
}