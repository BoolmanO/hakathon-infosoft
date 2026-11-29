import { invoke } from "@tauri-apps/api/core";
import Database from "@tauri-apps/plugin-sql";
import ArrowRight from "lucide-react/icons/arrow-right";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { currentLesson, currentModule } from "@/lib/demo-learning";

export function LearningPage() {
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
        <p className="text-xs font-medium text-primary">
          Урок {currentModule.completed + 1} из {currentModule.lessons.length}
        </p>
        <h2 id="next-lesson" className="mt-2 text-xl font-semibold tracking-tight">{currentLesson}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Как запустить корутину отдельной задачей и дождаться её результата.
        </p>
        <Button className="mt-4" asChild>
          <a href="#/lesson">
            <span>Продолжить урок</span>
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
