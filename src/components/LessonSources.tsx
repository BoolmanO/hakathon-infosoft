import { useEffect, useState, type RefObject } from "react";
import { getCitationExcerpt } from "@/lib/rag-runtime";
import type { LessonCitation } from "@/providers/types";

type Result = { kind: "loading" | "missing" | "error" } | { kind: "ready"; content: string };

function CitationExcerpt({ courseId, citation }: { courseId: string; citation: LessonCitation }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Result>({ kind: "loading" });
  useEffect(() => {
    if (!open) return;
    let active = true;
    setResult({ kind: "loading" });
    void getCitationExcerpt(courseId, citation).then(
      (content) => { if (active) setResult(content === null ? { kind: "missing" } : { kind: "ready", content }); },
      () => { if (active) setResult({ kind: "error" }); },
    );
    return () => { active = false; };
  }, [open, courseId, citation]);

  return (
    <details className="min-w-0 rounded-8 border border-line bg-surface p-(--space-12)" onToggle={(event) => {
      const next = event.currentTarget.open;
      if (next) setResult({ kind: "loading" });
      setOpen(next);
    }}>
      <summary className="cursor-pointer font-medium text-secondary wrap-anywhere focus-visible:underline focus-visible:underline-offset-4">
        {citation.filename}{citation.page !== undefined ? `, стр. ${citation.page}` : ""}
      </summary>
      {open && <div className="mt-(--space-12) text-muted">
        {result.kind === "ready" ? (
          <blockquote className="whitespace-pre-wrap wrap-anywhere border-s-2 border-secondary-line ps-(--space-12)">{result.content}</blockquote>
        ) : (
          <p role="status">{result.kind === "loading" ? "Открываем фрагмент…"
            : result.kind === "error" ? "Не удалось прочитать фрагмент. Закрой и открой источник ещё раз."
            : "Исходный фрагмент больше недоступен. Возможно, учебник удалён или заменён."}</p>
        )}
      </div>}
    </details>
  );
}

export function LessonSources({ courseId, citations, headingRef }: {
  courseId: string;
  citations: readonly LessonCitation[];
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  return (
    <section className="lesson-sources space-y-(--space-6) text-sm" aria-labelledby="lesson-sources">
      <h2 id="lesson-sources" ref={headingRef} tabIndex={-1} className="font-semibold text-secondary">Источники</h2>
      <p className="text-xs text-muted">Открой источник, чтобы прочитать сохранённый фрагмент.</p>
      <ul className="grid list-none gap-(--space-6)">
        {citations.map((citation) => (
          <li className="min-w-0" key={`${courseId}:${citation.id}`}><CitationExcerpt courseId={courseId} citation={citation} /></li>
        ))}
      </ul>
    </section>
  );
}
