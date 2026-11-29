import type { ReactElement } from "react";
import type { RoadmapModule } from "@/providers/types";

export function CurrentModule({ module }: { module: RoadmapModule }): ReactElement {
  const { order, title, completed, lessons, progress } = module;

  return (
    <section className="mb-2 min-w-0 rounded-lg border border-primary-line bg-primary-soft px-1 py-1.5 sm:px-2.5 sm:py-2" aria-label="Текущий модуль">
      <p className="sr-only text-xs font-medium text-primary sm:not-sr-only">Текущий модуль</p>
      <h2 className="flex min-w-0 items-baseline justify-center gap-1.5 text-sm font-semibold sm:mt-0.5 sm:justify-start">
        <span className="shrink-0 font-mono text-xs text-primary">{order}</span>
        <span className="sr-only sm:not-sr-only sm:min-w-0 sm:truncate">{title}</span>
      </h2>
      <div className="mt-0.5 flex items-baseline justify-center gap-2 text-xs tabular-nums sm:mt-1.5 sm:justify-between">
        <span className="sr-only text-muted sm:not-sr-only">{completed} из {lessons.length} уроков</span>
        <span className="font-semibold text-primary">{progress}%</span>
      </div>
      <div
        className="sr-only sm:not-sr-only sm:mt-1.5 sm:flex sm:gap-0.5"
        role="progressbar"
        aria-label="Прогресс модуля"
        aria-valuenow={progress}
        aria-valuetext={`${completed} из ${lessons.length} уроков, ${progress}%`}
      >
        {lessons.map((lesson) => (
          <span key={lesson.id} className={`h-1 flex-1 rounded-sm ${lesson.status !== "AVAILABLE" ? "bg-primary" : "bg-primary-line"}`} />
        ))}
      </div>
    </section>
  );
}
