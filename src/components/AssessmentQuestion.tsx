import { useId, type ReactElement } from "react";
import { Markdown } from "@/components/Markdown";
import { Input } from "@/components/ui/input";
import type { QuestionView } from "@/providers/types";

export function AssessmentQuestion({ question, answer, onAnswer, number }: {
  question: QuestionView;
  answer: string;
  number?: number;
  onAnswer: (answer: string) => void;
}): ReactElement {
  const promptId = useId();
  const numeric = question.kind === "short" && question.answerMode === "numeric-equivalent";
  return (
    <div className="min-w-0 space-y-(--space-6)">
      <div id={promptId}>
        {number !== undefined && <p className="mb-(--space-6) text-xs font-medium text-muted">Вопрос {number}</p>}
        <Markdown links={false}>{question.promptMd}</Markdown>
      </div>
      {question.kind === "short" ? (
        <>
          <Input aria-labelledby={promptId} aria-describedby={numeric ? `${promptId}-format` : undefined}
            autoComplete="off" value={answer} onChange={(event) => onAnswer(event.target.value)} />
          {numeric && <p id={`${promptId}-format`} className="text-xs text-muted">Можно ввести число или дробь, например 0,5 или 1/2.</p>}
        </>
      ) : (
        <div role="radiogroup" aria-labelledby={promptId} className="space-y-(--space-6)">
          {question.options.map((option) => {
            const optionId = `${promptId}-${option.id}`;
            return (
              <div key={option.id} className="assessment-option relative flex items-start gap-(--space-6) rounded-8 border border-line px-(--space-12) py-(--space-6) has-checked:border-primary-line has-checked:bg-primary-soft">
                <input id={optionId} aria-labelledby={`${optionId}-text`} className="peer mt-(--space-3) focus-visible:outline-none"
                  type="radio" name={promptId} value={option.id} checked={answer === option.id}
                  onChange={() => onAnswer(option.id)} />
                <label htmlFor={optionId} className="absolute inset-0 cursor-pointer">
                  <span className="sr-only">{option.labelMd}</span>
                </label>
                <div id={`${optionId}-text`} className="min-w-0 peer-focus-visible:underline peer-focus-visible:underline-offset-4">
                  <Markdown links={false}>{option.labelMd}</Markdown>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
