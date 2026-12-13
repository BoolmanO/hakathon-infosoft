import BookOpen from "lucide-react/icons/book-open";
import FileText from "lucide-react/icons/file-text";
import Network from "lucide-react/icons/network";
import NotebookPen from "lucide-react/icons/notebook-pen";
import Route from "lucide-react/icons/route";
import Sparkles from "lucide-react/icons/sparkles";
import { useEffect, useRef } from "react";
import "./course-planning.css";

const phaseLabels = {
  clarifying: "Готовим уточняющие вопросы…",
  sources: "Читаем выдержки из учебников…",
  planning: "Подбираем модули и темы уроков…",
  saving: "Сохраняем план курса…",
  attaching: "Подключаем учебники к курсу…",
} as const;

export type CoursePlanningPhase = keyof typeof phaseLabels;

const moduleIcons = [BookOpen, Route, Network];

export function CoursePlanning({ phase, subject, hasSources }: {
  phase: CoursePlanningPhase;
  subject: string;
  hasSources: boolean;
}) {
  const panel = useRef<HTMLElement>(null);
  const SourceIcon = hasSources ? FileText : NotebookPen;

  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center shade p-(--space-12)">
      <section
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="course-planning-title"
        className="course-planning panel floating-surface w-full max-w-lg overflow-y-auto text-center outline-none"
        onKeyDown={(event) => {
          if (event.key === "Tab") event.preventDefault();
        }}
      >
        <h3 id="course-planning-title" className="text-xl font-semibold">Собираем курс</h3>

        <div className="course-planning-illustration" aria-hidden="true">
          <div className="course-planning-line course-planning-intake"><span /></div>
          <div className="course-planning-line course-planning-trunk" />
          <div className="course-planning-line course-planning-branches" />
          {moduleIcons.map((Icon, index) => (
            <div key={index} className="course-planning-branch" data-branch={index}>
              <div className="course-planning-line"><span /></div>
              <div className="course-planning-module">
                <Icon />
                <div className="course-planning-strokes"><span /><span /></div>
              </div>
            </div>
          ))}
          <div className="course-planning-source">
            <SourceIcon />
            <div className="course-planning-strokes"><span /><span /></div>
          </div>
          <div className="course-planning-core"><Sparkles /></div>
        </div>

        <p role="status" aria-atomic="true" className="text-sm font-medium text-primary">{phaseLabels[phase]}</p>
        {subject && <p className="mt-(--space-3) line-clamp-1 text-xs text-muted wrap-anywhere">{subject}</p>}
      </section>
    </div>
  );
}
