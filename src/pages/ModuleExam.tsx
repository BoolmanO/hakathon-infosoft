import { useEffect, useState, type ReactElement } from "react";
import { AssessmentForm } from "@/components/AssessmentForm";
import { Button } from "@/components/ui/button";
import { useLearning } from "@/providers/learning";
import type { AssessmentView, RoadmapModule } from "@/providers/types";

const examDraftKey = (examId: string, variant: number) => `kerno.exam-draft:${examId}:${variant}`;

function initialVariant(examId: string, attempts: number): number {
  try {
    if (localStorage.getItem(examDraftKey(examId, attempts))) return attempts;
  } catch {
    // When storage is unavailable, the last completed attempt remains accessible.
  }
  return Math.max(0, attempts - 1);
}

function PlannedAssessment({ moduleId, examId }: { moduleId: string; examId: string }): ReactElement {
  const learning = useLearning();
  const [variant, setVariant] = useState(() => initialVariant(examId, learning.getAttempts(examId).length));
  const [assessment, setAssessment] = useState<AssessmentView>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    learning.loadExam(moduleId, variant).then(
      (loaded) => { if (active) setAssessment(loaded); },
      (cause: unknown) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : typeof cause === "string" ? cause : "Не удалось открыть контрольную.");
      },
    );
    return () => { active = false; };
  }, [learning, moduleId, variant, retry]);

  if (!assessment) return (
    <section className="panel motion-enter-surface space-y-(--space-12)" aria-labelledby="exam-load-title">
      <h2 id="exam-load-title" className="font-semibold">{error ? "Не удалось открыть вариант" : "Готовим контрольную"}</h2>
      {error ? (
        <>
          <p role="alert" className="text-sm text-error wrap-anywhere">{error}</p>
          <Button type="button" onClick={() => { setError(""); setRetry((value) => value + 1); }}>Повторить</Button>
        </>
      ) : <>
        <div className="generation-skeleton" aria-hidden="true"><span /><span /><span /></div>
        <p role="status" className="text-sm text-muted">Если вариант уже подготовлен, откроем его из хранилища.</p>
      </>}
    </section>
  );

  return (
    <AssessmentForm
      key={variant}
      assessment={assessment}
      draftKey={examDraftKey(examId, variant)}
      previous={learning.getAttempts(examId)[variant]}
      onSubmit={(answers, attemptId) => learning.submitExam(moduleId, assessment.questions.map(({ id }) => id), answers, attemptId)}
      onRetry={() => {
        setAssessment(undefined);
        setVariant(learning.getAttempts(examId).length);
      }}
    />
  );
}

const attemptDate = new Intl.DateTimeFormat("ru", { dateStyle: "medium", timeStyle: "short" });

export function ModuleExam({ module, planned = false }: { module?: RoadmapModule; planned?: boolean }): ReactElement {
  const learning = useLearning();
  const exam = module?.exam;
  const attempts = exam ? learning.getAttempts(exam.id) : [];
  const assessment = module && exam && exam.status !== "LOCKED" && !planned ? learning.getExam(module.id) : null;
  return (
    <div className="space-y-(--space-12)">
      {!module || !exam || exam.status === "LOCKED" ? (
        <p className="panel text-sm">{exam ? "Заверши уроки модуля, чтобы открыть контрольную." : "Контрольная недоступна."}</p>
      ) : planned ? (
        <PlannedAssessment moduleId={module.id} examId={exam.id} />
      ) : assessment && (
        <AssessmentForm
          assessment={assessment}
          draftKey={examDraftKey(assessment.id, 0)}
          previous={attempts.at(-1)}
          onSubmit={(answers, attemptId) => learning.submitExam(module.id, assessment.questions.map(({ id }) => id), answers, attemptId)}
        />
      )}
      {attempts.length > 0 && (
        <details className="panel">
          <summary className="cursor-pointer font-medium">История попыток ({attempts.length})</summary>
          <ol className="mt-(--space-12) list-decimal space-y-(--space-6) pl-(--space-24) text-sm">
            {attempts.map(({ attemptId, submittedAt, percent, passed }) => (
              <li key={attemptId}>
                <time dateTime={submittedAt}>{attemptDate.format(new Date(submittedAt))}</time>
                {" · "}<span className={passed ? "text-great" : "text-alarm"}>{percent}% · {passed ? "Зачёт" : "Ниже порога"}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
      <a href="#/roadmap" className="inline-block text-sm text-primary underline underline-offset-4">К курсу</a>
    </div>
  );
}
