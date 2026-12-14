import ArrowRight from "lucide-react/icons/arrow-right";
import Layers from "lucide-react/icons/layers";
import List from "lucide-react/icons/list";
import Network from "lucide-react/icons/network";
import { useState, type ReactElement } from "react";
import { SkillTree, roadmapToChapters } from "@/components/SkillTree";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { CourseInfo, LearningAction, RoadmapModule } from "@/providers/types";
import "./study.css";

export function RoadmapPage({ course, modules, action }: {
  course: CourseInfo;
  modules: RoadmapModule[];
  action: LearningAction | null;
}): ReactElement {
  const [view, setView] = useState<"list" | "graph">("list");
  const chapters = roadmapToChapters(modules);
  const total = modules.reduce((sum, module) => sum + module.lessons.length, 0);
  const done = modules.reduce((sum, module) => sum + module.completed, 0);
  const cleared = chapters.filter((chapter) => chapter.cleared).length;
  const progress = total ? Math.round(done * 100 / total) : 0;

  return (
    <div className="study-roadmap space-y-(--space-12)">
      <section className="study-roadmap-summary panel" aria-labelledby="roadmap-course">
        <div className="space-y-(--space-6)">
          <p className="study-eyebrow"><Layers aria-hidden="true" />План обучения</p>
          <h2 id="roadmap-course" className="text-xl font-semibold wrap-anywhere">{course.title}</h2>
          {course.description && <p className="text-sm text-muted wrap-anywhere">{course.description}</p>}
          {action && (
            <Button asChild className="mt-(--space-6)"><a href={action.href}><span>{action.label}</span><ArrowRight aria-hidden="true" /></a></Button>
          )}
        </div>
        {total > 0 && (
          <div className="space-y-(--space-6)">
            <p className="text-sm font-semibold tabular-nums">{done} из {total} уроков</p>
            <Progress value={progress} aria-label="Прогресс курса" aria-valuetext={`Зачтено ${done} из ${total} уроков`} />
            <p className="text-xs text-muted">Завершено модулей: {cleared} из {modules.length}</p>
          </div>
        )}
      </section>
      {modules.length === 0 ? <p className="text-sm text-muted">В этом курсе пока нет тем уроков.</p> : (
        <>
          <div className="study-view-toggle" role="group" aria-label="Вид карты курса">
            <Button type="button" variant={view === "list" ? "default" : "outline"} aria-pressed={view === "list"} onClick={() => setView("list")}>
              <List aria-hidden="true" />Список
            </Button>
            <Button type="button" variant={view === "graph" ? "default" : "outline"} aria-pressed={view === "graph"} onClick={() => setView("graph")}>
              <Network aria-hidden="true" />Схема
            </Button>
          </div>
          <SkillTree chapters={chapters} mode={view === "list" ? "list" : "auto"} currentHref={action?.href} />
        </>
      )}
    </div>
  );
}
