import { useEffect, useRef, useState, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { LessonPage } from "@/pages/LessonPage";
import { useLearning } from "@/providers/learning";
import { rememberTodayLesson } from "@/providers/today";
import type { LessonStage } from "@/lib/lesson-methodist";
import type { RoadmapLesson } from "@/providers/types";

const stageLabel: Record<LessonStage, string> = {
  cache: "Проверяем, сохранён ли урок",
  sources: "Ищем материалы по теме",
  writing: "Готовим объяснение и мини-тест",
  saving: "Сохраняем урок для работы офлайн",
};

type LessonLoad = { status: "loading"; stage: LessonStage } | { status: "ready" } | { status: "error"; message: string };

export function PlannedLessonPage({ topic }: { topic: RoadmapLesson }): ReactElement {
  const learning = useLearning();
  const [attempt, setAttempt] = useState(0);
  const stateHeading = useRef<HTMLHeadingElement>(null);
  const [load, setLoad] = useState<LessonLoad>({ status: "loading", stage: "cache" });

  useEffect(() => {
    let active = true;
    learning.loadLesson(topic.id, (stage) => {
      if (active) setLoad({ status: "loading", stage });
    }).then(
      () => {
        if (!active) return;
        rememberTodayLesson(learning.getCourse().id, topic.id);
        setLoad({ status: "ready" });
      },
      (error: unknown) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : typeof error === "string" ? error : "Не удалось подготовить урок.";
        setLoad({ status: "error", message });
      },
    );
    return () => { active = false; };
  }, [learning, topic.id, attempt]);

  useEffect(() => {
    if (attempt > 0) stateHeading.current?.focus({ preventScroll: true });
  }, [attempt]);

  if (load.status === "ready") return <LessonPage lesson={learning.getLesson(topic.id)} focusOnLoad />;

  return (
    <section className="panel lesson-article lesson-view motion-enter-surface space-y-(--space-12)" aria-labelledby="topic-title">
      <h1 id="topic-title" ref={stateHeading} tabIndex={-1} className="page-title wrap-anywhere">{topic.title}</h1>
      {topic.summary && <p className="text-sm text-muted wrap-anywhere">{topic.summary}</p>}
      {load.status === "loading" ? (
        <>
          <div className="generation-skeleton" aria-hidden="true"><span /><span /><span /></div>
          <div role="status" className="text-sm text-muted">
            <p key={load.stage} className="generation-stage">{stageLabel[load.stage]}…</p>
          </div>
        </>
      ) : <p role="alert" className="assessment-result bg-error-soft text-sm text-error wrap-anywhere">{load.message}</p>}
      <div className="flex flex-wrap gap-(--space-6)">
        {load.status === "error" && <Button type="button" onClick={() => {
          setLoad({ status: "loading", stage: "cache" });
          setAttempt((value) => value + 1);
        }}>Повторить</Button>}
        <Button asChild variant="outline"><a href="#/roadmap">К курсу</a></Button>
      </div>
    </section>
  );
}
