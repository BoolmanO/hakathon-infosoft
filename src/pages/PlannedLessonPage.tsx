import { useEffect, useState, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { LessonPage } from "@/pages/LessonPage";
import { useLearning } from "@/providers/learning";
import type { RoadmapLesson } from "@/providers/types";

type LessonLoad = { status: "loading" } | { status: "ready" } | { status: "error"; message: string };

export function PlannedLessonPage({ topic }: { topic: RoadmapLesson }): ReactElement {
  const learning = useLearning();
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<LessonLoad>({ status: "loading" });

  useEffect(() => {
    let active = true;
    learning.loadLesson(topic.id).then(
      () => { if (active) setLoad({ status: "ready" }); },
      (error: unknown) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : typeof error === "string" ? error : "Не удалось подготовить урок.";
        setLoad({ status: "error", message });
      },
    );
    return () => { active = false; };
  }, [learning, topic.id, attempt]);

  if (load.status === "ready") return <LessonPage lesson={learning.getLesson(topic.id)} />;

  return (
    <section className="panel space-y-3" aria-labelledby="topic-title">
      <h2 id="topic-title" className="text-lg font-semibold wrap-anywhere">{topic.title}</h2>
      {load.status === "loading" ? (
        <p role="status" className="text-sm text-muted">Загружаем урок. При первом открытии методист подготовит материал и мини-тест.</p>
      ) : <p role="alert" className="text-sm text-review wrap-anywhere">{load.message}</p>}
      <div className="flex flex-wrap gap-2">
        {load.status === "error" && <Button type="button" onClick={() => {
          setLoad({ status: "loading" });
          setAttempt((value) => value + 1);
        }}>Повторить</Button>}
        <Button asChild variant="outline"><a href="#/roadmap">К курсу</a></Button>
      </div>
    </section>
  );
}
