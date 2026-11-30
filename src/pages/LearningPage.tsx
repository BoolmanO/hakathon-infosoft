import { invoke } from "@tauri-apps/api/core";
import Database from "@tauri-apps/plugin-sql";
import ArrowRight from "lucide-react/icons/arrow-right";
import { useState, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import type { CourseInfo, LessonView } from "@/providers/types";

export function LearningPage({ course, lesson }: { course: CourseInfo; lesson: LessonView | null }): ReactElement {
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
          {lesson?.title ?? "Все уроки пройдены"}
        </h2>
        {lesson && <p className="mt-2 text-sm leading-relaxed text-muted">{lesson.summary}</p>}
        <Button className="mt-4" asChild>
          <a href={lesson ? `#/lesson/${lesson.id}` : "#/roadmap"}>
            <span>{lesson ? "Продолжить урок" : "Открыть роадмап"}</span>
            <ArrowRight aria-hidden="true" />
          </a>
        </Button>
      </section>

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
