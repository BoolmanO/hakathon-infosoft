import type { ReactElement } from "react";
import { SkillTree, roadmapToChapters } from "@/components/SkillTree";
import type { CourseInfo, RoadmapModule } from "@/providers/types";

/**
 * Дорожная карта курса — дерево глав.
 *
 * Глава нарисована овалом, уроки — ветками от неё, контрольная собирает ветки
 * обратно в ствол. Ветки и главы открываются последовательно, поэтому дальше
 * по дереву не пройти, пока не закрыты текущие карточки и задания.
 */
export function RoadmapPage({ course, modules }: { course: CourseInfo; modules: RoadmapModule[] }): ReactElement {
  const total = modules.reduce((sum, module) => sum + module.lessons.length, 0);
  const done = modules.reduce((sum, module) => sum + module.completed, 0);
  const cleared = modules.filter((module) => roadmapToChapters([module])[0].cleared).length;

  return (
    <div className="space-y-4">
      <div className="panel space-y-2">
        <h2 className="text-xl font-semibold">{course.title}</h2>
        <p className="text-sm text-muted">{course.description}</p>
        <p className="text-sm text-primary tabular-nums">
          {cleared} из {modules.length} глав закрыто · {done} из {total} карточек
        </p>
      </div>

      <SkillTree chapters={roadmapToChapters(modules)} />
    </div>
  );
}
