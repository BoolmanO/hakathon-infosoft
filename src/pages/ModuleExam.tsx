import type { ReactElement } from "react";
import { AssessmentForm } from "@/components/AssessmentForm";
import { useLearning } from "@/providers/learning";
import type { RoadmapModule } from "@/providers/types";

export function ModuleExam({ module }: { module?: RoadmapModule }): ReactElement {
  const learning = useLearning();
  const assessment = module && module.exam.status !== "LOCKED" ? learning.getExam(module.id) : null;
  return (
    <div className="space-y-4">
      {!module || !assessment ? (
        <p className="panel text-sm">{module ? "Заверши уроки модуля, чтобы открыть контрольную." : "Модуль не найден."}</p>
      ) : (
        <AssessmentForm
          assessment={assessment}
          previous={learning.getAttempts(module.exam.id).at(-1)}
          onSubmit={(answers, attemptId) => learning.submitExam(module.id, assessment.questions.map(({ id }) => id), answers, attemptId)}
        />
      )}
      <a href="#/roadmap" className="inline-block text-sm text-primary underline underline-offset-4">К роадмапу</a>
    </div>
  );
}
