import { useId, type ReactElement } from "react";
import { Markdown } from "@/components/Markdown";
import { Input } from "@/components/ui/input";
import type { QuestionView } from "@/providers/types";

export function AssessmentQuestion({ question, answer, onAnswer }: {
  question: QuestionView;
  answer: string;
  onAnswer: (answer: string) => void;
}): ReactElement {
  const promptId = useId();
  return (
    <div className="min-w-0 space-y-2">
      <div id={promptId}><Markdown links={false}>{question.promptMd}</Markdown></div>
      {question.kind === "short" ? (
        <Input aria-labelledby={promptId} value={answer} onChange={(event) => onAnswer(event.target.value)} />
      ) : (
        <div role="radiogroup" aria-labelledby={promptId} className="space-y-2">
          {question.options.map((option) => {
            const optionId = `${promptId}-${option.id}`;
            return (
              <div key={option.id} className="relative flex items-start gap-2 rounded-md border border-line px-3 py-2 has-checked:border-primary-line has-checked:bg-primary-soft">
                <input id={optionId} aria-labelledby={`${optionId}-text`} className="peer mt-1 focus-visible:outline-none"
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
