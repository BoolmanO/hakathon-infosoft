import ArrowRight from "lucide-react/icons/arrow-right";
import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { LearningAction, RoadmapModule } from "@/providers/types";

export function CurrentModule({
  courseTitle, module, action,
}: {
  courseTitle: string;
  module?: RoadmapModule;
  action: LearningAction;
}): ReactElement {
  return (
    <section
      className="sidebar-progress mb-(--space-12) min-w-0 space-y-(--space-6) rounded-8 border border-primary-line bg-primary-soft p-(--space-12)"
      aria-label="Текущий курс"
    >
      <h2 className="text-sm font-semibold wrap-anywhere">{courseTitle}</h2>
      {module && (
        <div className="space-y-(--space-6)">
          <div className="flex items-start justify-between gap-(--space-6) text-xs text-muted">
            <p className="min-w-0 wrap-anywhere">{module.title}</p>
            <p className="shrink-0 tabular-nums" aria-hidden="true">{module.completed}/{module.lessons.length}</p>
          </div>
          <Progress
            className="h-1 rounded-2 bg-primary-line"
            value={module.progress}
            aria-label="Прогресс модуля"
            aria-valuetext={`${module.completed} из ${module.lessons.length} уроков, ${module.progress}%`}
          />
        </div>
      )}
      <Button asChild variant="outline" className="mt-(--space-6) min-h-8 w-full justify-between border-primary-line text-primary">
        <a href={action.href}>
          <span>{action.label}</span>
          <ArrowRight aria-hidden="true" />
        </a>
      </Button>
    </section>
  );
}
