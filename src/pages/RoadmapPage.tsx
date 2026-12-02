import type { ReactElement } from "react";
import { SkillTree, roadmapToChapters } from "@/components/SkillTree";
import type { CourseInfo, RoadmapModule } from "@/providers/types";

/**
 * Дорожная карта курса — дерево глав.
 *
 * Глава нарисована овалом, уроки висят ветками по обе стороны ствола, а внизу
 * ветки снова сходятся в узел контрольной, от которого ствол идёт к следующей
 * главе. Непройденные уроки и главы закрыты: дальше по дереву не пройти, пока
 * не закрыты текущие карточки и задания.
 */
export function RoadmapPage({ course, modules }: { course: CourseInfo; modules: RoadmapModule[] }): ReactElement {
  const chapters = roadmapToChapters(modules);
  const total = modules.reduce((sum, module) => sum + module.lessons.length, 0);
  const done = modules.reduce((sum, module) => sum + module.completed, 0);
  const cleared = chapters.filter((chapter) => chapter.cleared).length;

  return (
    <div className="space-y-4">
      <div className="panel space-y-2">
        <h2 className="text-xl font-semibold">{course.title}</h2>
        <p className="text-sm text-muted">{course.description}</p>
        {modules.length > 0 && (
          <p className="text-sm text-primary tabular-nums">
            {cleared} из {modules.length} глав закрыто · {done} из {total} карточек
          </p>
        )}
      </div>

      {modules.length === 0
        ? <p className="text-sm text-muted">В этом курсе пока нет тем уроков.</p>
        : <SkillTree chapters={chapters} />}
    </div>
  );
}
