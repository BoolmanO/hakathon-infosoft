import type { ReactElement } from "react";
import type { CoursePlan } from "@/lib/llm";
import type { CourseInfo } from "@/providers/types";
import { SkillTree, planToChapters } from "@/components/SkillTree";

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
 * только со встроенным курсом. Поэтому план показывается тем же древом: главы
 * овалами, темы уроков ветками, и всё, кроме входа, пока закрыто.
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
    <div className="space-y-(--space-12)">
      <div className="panel space-y-(--space-6)">
        <h2 className="text-xl font-semibold">{plan.title || course.title}</h2>
        <p className="text-sm text-muted">{plan.summary || course.description}</p>
        <p className="text-sm text-primary">
          {plan.modules.length} {moduleWord(plan.modules.length)} · {lessons} уроков · план от ИИ
        </p>
      </div>

      <SkillTree chapters={planToChapters(course, plan)} />

      <p className="text-xs text-muted">
        Уроки и задания для этого курса ещё не созданы: сейчас их можно пройти только у встроенного курса.
      </p>
    </div>
  );
}
