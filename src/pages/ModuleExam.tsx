import { useEffect, useState, type ReactElement } from "react";
import { AssessmentForm } from "@/components/AssessmentForm";
import { Button } from "@/components/ui/button";
import { useLearning } from "@/providers/learning";
import type { AssessmentView, RoadmapModule } from "@/providers/types";

function PlannedAssessment({ moduleId, examId }: { moduleId: string; examId: string }): ReactElement {
  const learning = useLearning();
  const [variant, setVariant] = useState(() => Math.max(0, learning.getAttempts(examId).length - 1));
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
    <section className="panel space-y-3">
      {error ? (
        <>
          <p role="alert" className="text-sm text-review wrap-anywhere">{error}</p>
          <Button type="button" onClick={() => { setError(""); setRetry((value) => value + 1); }}>Повторить</Button>
        </>
      ) : <p role="status" className="text-sm text-muted">Загружаем вариант контрольной…</p>}
    </section>
  );

  return (
    <AssessmentForm
      key={variant}
      assessment={assessment}
      previous={learning.getAttempts(examId)[variant]}
      onSubmit={(answers, attemptId) => learning.submitExam(moduleId, assessment.questions.map(({ id }) => id), answers, attemptId)}
      onRetry={() => {
        setAssessment(undefined);
        setVariant(learning.getAttempts(examId).length);
      }}
    />
  );
}

export function ModuleExam({ module, planned = false }: { module?: RoadmapModule; planned?: boolean }): ReactElement {
  const learning = useLearning();
  const exam = module?.exam;
  const assessment = module && exam && exam.status !== "LOCKED" && !planned ? learning.getExam(module.id) : null;
  return (
    <div className="space-y-4">
      {!module || !exam || exam.status === "LOCKED" ? (
        <p className="panel text-sm">{exam ? "Заверши уроки модуля, чтобы открыть контрольную." : "Контрольная недоступна."}</p>
      ) : planned ? (
        <PlannedAssessment moduleId={module.id} examId={exam.id} />
      ) : assessment && (
        <AssessmentForm
          assessment={assessment}
          previous={learning.getAttempts(exam.id).at(-1)}
          onSubmit={(answers, attemptId) => learning.submitExam(module.id, assessment.questions.map(({ id }) => id), answers, attemptId)}
        />
      )}
      <a href="#/roadmap" className="inline-block text-sm text-primary underline underline-offset-4">К курсу</a>
    </div>
  );
}
