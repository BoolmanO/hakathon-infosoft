import { Check } from "lucide-react";
import { currentModule } from "../lib/demo-learning";

export function RoadmapPage() {
  const { title, lessons, completed } = currentModule;

  return (
    <section className="panel" aria-labelledby="roadmap-module">
      <h2 id="roadmap-module" className="text-lg font-semibold">
        {title}
      </h2>
      <ol className="mt-3 divide-y divide-line">
        {lessons.map((lesson, index) => {
          const active = index === completed;
          return (
            <li key={lesson} className="flex items-baseline gap-3 py-2.5 text-sm">
              <span className="w-5 shrink-0 font-mono text-xs text-muted" aria-hidden="true">
                {index + 1}
              </span>
              {active ? (
                <a href="#/lesson" className="font-semibold text-primary underline underline-offset-4">
                  {lesson}
                </a>
              ) : (
                <span>{lesson}</span>
              )}
              {index < completed && (
                <span className="ml-auto text-library">
                  <Check aria-hidden="true" className="size-4" />
                  <span className="sr-only">Пройден</span>
                </span>
              )}
              {active && <span className="ml-auto text-xs font-medium text-primary">Сейчас</span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
