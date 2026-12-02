import { invoke } from "@tauri-apps/api/core";
import Database from "@tauri-apps/plugin-sql";
import ArrowRight from "lucide-react/icons/arrow-right";
import { useState, type ReactElement } from "react";
import { SkillTree, roadmapToChapters } from "@/components/SkillTree";
import { Button } from "@/components/ui/button";
import type { CourseInfo, LessonView, RoadmapModule } from "@/providers/types";

export function LearningPage({
  course,
  lesson,
  modules = [],
  hasContent = true,
}: {
  course: CourseInfo;
  lesson: LessonView | null;
  modules?: RoadmapModule[];
  hasContent?: boolean;
}): ReactElement {
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState("");

  async function checkDesktop() {
    setChecking(true);
    setStatus("");

    try {
      const response = await invoke<string>("greet");
      const database = Database.get("sqlite:kerno.db");
      await database.select(
        "SELECT rowid FROM chunks_fts WHERE chunks_fts MATCH $1 LIMIT 1",
        ["kerno"],
      );
      setStatus(`${response} Поиск SQLite FTS5 работает.`);
    } catch (error) {
      console.error("Desktop check failed", error);
      setStatus("Не удалось проверить Rust и SQLite.");
    } finally {
      setChecking(false);
    }
  }



  return (
    <div className="space-y-5">
      <section className="panel border-primary-line bg-primary-soft" aria-labelledby="next-lesson">
        <p className="text-xs font-medium text-primary">{course.title}</p>
        <h2 id="next-lesson" className="mt-2 text-xl font-semibold tracking-tight">
          {!hasContent ? "Содержимое курса ещё не создано" : lesson?.title ?? "Все уроки пройдены"}
        </h2>
        {hasContent && lesson && <p className="mt-2 text-sm leading-relaxed text-muted">{lesson.summary}</p>}
        {!hasContent && (
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Курс собран по вашему описанию. Уроки и задания появятся, когда для курса создадут модули.
          </p>
        )}
        <Button className="mt-4" asChild>
          <a href={hasContent && lesson ? `#/lesson/${lesson.id}` : "#/roadmap"}>
            <span>{hasContent && lesson ? "Продолжить урок" : "Открыть курс"}</span>
            <ArrowRight aria-hidden="true" />
          </a>
        </Button>
      </section>

      {modules.length > 0 && (
        <section className="space-y-2" aria-label="Древо курса">
          <h2 className="text-lg font-semibold">Древо курса</h2>
          <p className="text-sm text-muted">
            Ветки открываются по очереди: пока не пройдены карточки и контрольная текущей ветки, следующая остаётся закрытой.
          </p>
          <SkillTree chapters={roadmapToChapters(modules)} />
        </section>
      )}

      <details className="rounded-md border border-line bg-surface px-4 py-3 text-sm">
        <summary className="cursor-pointer font-medium">Хранилище</summary>
        <p className="mt-2 text-muted">Локальная база данных и полнотекстовый поиск</p>
        <Button className="mt-3" variant="outline" type="button" disabled={checking} onClick={checkDesktop}>
          {checking ? "Проверяем…" : "Проверить Rust и SQLite"}
        </Button>
        <p className="text-sm [&:not(:empty)]:mt-2" role="status">{status}</p>
      </details>
    </div>
  );
}
