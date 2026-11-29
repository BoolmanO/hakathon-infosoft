import type { ReactElement } from "react";
import { AssessmentForm } from "@/components/AssessmentForm";
import { useLearning } from "@/providers/learning";

export function DiagnosticsPage(): ReactElement {
  const learning = useLearning();
  const assessment = learning.getDiagnostic();
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Верные ответы отмечают знакомые темы на роадмапе.</p>
      <AssessmentForm
        assessment={assessment}
        previous={learning.getAttempts(assessment.id).at(-1)}
        onSubmit={(answers, attemptId) => learning.submitDiagnostic(answers, attemptId)}
      />
      <a href="#/roadmap" className="inline-block text-sm text-primary underline underline-offset-4">К роадмапу</a>
    </div>
  );
}
